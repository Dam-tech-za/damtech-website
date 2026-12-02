/**
 * Quote pipeline, database side: load the ACTIVE parameter version, price,
 * review, decide who approves, and record the run plus its inbox item.
 * Nothing is sent from here. Rates never leave the database.
 */
import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { ENGINES, type EngineName, type EngineContext } from "./index.ts";
import { nearestStandardSize, standardSizes, type ReservoirParams } from "./reservoir.ts";
import type { StockLedgers } from "./hdpe.ts";
import { runPipelineCore, type CalcOutput, type PipelineRequest } from "./pipeline-core.ts";
import { isAutoSendEnabled, loadAuthorityRules } from "./store.ts";

export type RunArgs = {
  engine: EngineName;
  input: Record<string, unknown>;
  request: PipelineRequest;
  rfqId?: string | null;
  /** Reservoir: price the nearest standard size to this capacity. */
  capacityKl?: number | null;
  /** What the enquiry mapping assumed, shown on the inbox card. */
  assumptions?: string[];
  asOf?: string;
};

async function activeParams(engine: string): Promise<{ version: string; params: unknown } | null> {
  const db = createServiceRoleClient();
  const { data, error } = await db.from("pricing_parameter_versions").select("version, params").eq("engine", engine).eq("status", "active").maybeSingle();
  if (error) throw new Error(`Could not read the ${engine} parameters: ${error.message}`);
  return data as { version: string; params: unknown } | null;
}

async function stockLedgers(): Promise<StockLedgers> {
  const db = createServiceRoleClient();
  const [{ data: ledgers, error }, { data: issues, error: issueError }] = await Promise.all([
    db.from("ops_stock_ledgers").select("ledger, lot, received_m2, roll_m2"),
    db.from("ops_stock_issues").select("ledger, m2"),
  ]);
  if (error || issueError) throw new Error(`Could not read the stock ledgers: ${(error ?? issueError)!.message}`);
  const out: StockLedgers = {};
  for (const l of ledgers ?? []) {
    out[l.ledger] = { received_m2: l.received_m2, roll_m2: l.roll_m2, lot: l.lot ?? undefined, issued: (issues ?? []).filter((i) => i.ledger === l.ledger).map((i) => ({ m2: i.m2 })) };
  }
  return out;
}

async function minimumGpPct(): Promise<number> {
  const db = createServiceRoleClient();
  const { data } = await db.from("ops_rules").select("value").eq("key", "gp_targets").maybeSingle();
  const min = Number((data?.value as { minimum?: unknown } | null)?.minimum);
  return Number.isFinite(min) ? min * 100 : 20;
}

/** Price, review and route one enquiry. Returns the run id and where it went. */
export async function runQuotePipeline(args: RunArgs): Promise<{ runId: string; approvalId: string; decision: string; reasons: string[] }> {
  const db = createServiceRoleClient();
  const asOf = args.asOf ?? new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Johannesburg" });
  const { data: run, error: runError } = await db
    .from("ops_quote_runs")
    .insert({ rfq_id: args.rfqId ?? null, stage: "received", engine: args.engine, calculator_input: args.input, enrichment: { request: args.request, assumptions: args.assumptions ?? [], capacity_kl: args.capacityKl ?? null } })
    .select("id")
    .single();
  if (runError || !run) throw new Error(`Could not start the run: ${runError?.message}`);
  const fail = async (message: string) => {
    await db.from("ops_quote_runs").update({ stage: "failed", error: message, updated_at: new Date().toISOString() }).eq("id", run.id);
    throw new Error(message);
  };

  try {
    const engine = ENGINES[args.engine];
    const active = await activeParams(args.engine);
    if (!active) return await fail(`No approved ${args.engine} parameters are active.`);
    const params = engine.load(active.params);
    const context: EngineContext = {};
    if (args.engine === "hdpe") context.stock = await stockLedgers();
    if (args.engine === "reservoir") {
      const [alu, liner] = await Promise.all([activeParams("reservoir_aluzinc"), activeParams("reservoir_hdpe_liner")]);
      context.overlays = { aluzinc: alu?.params as never, hdpe_liner: liner?.params as never };
    }
    const input = structuredClone(args.input);
    if (args.engine === "reservoir" && args.capacityKl && !(input.diameter_m && input.rows)) {
      const size = nearestStandardSize(args.capacityKl, params as ReservoirParams);
      input.diameter_m = size.diameter_m;
      input.rows = size.rows;
      args.assumptions = [...(args.assumptions ?? []), `Nearest standard size to ${size.requested_kl} kL: ${size.diameter_m} m diameter, ${size.rows} rows (${size.volume_kl} kL)`];
    }
    const output = engine.price(input, params, asOf, context) as CalcOutput;

    const request = { ...args.request };
    if (args.engine === "reservoir") {
      const dia = Number(input.diameter_m);
      const rows = Number(input.rows);
      request.standard_size = standardSizes(params as ReservoirParams).some(([d, r]) => d === dia && r === rows);
    }
    const [rules, autoSend, minGp] = await Promise.all([loadAuthorityRules(), isAutoSendEnabled(), minimumGpPct()]);
    const result = runPipelineCore({ engine: args.engine, output, request, rules, autoSendEnabled: autoSend, minimumGpPct: minGp });
    const now = new Date().toISOString();

    await db
      .from("ops_quote_runs")
      .update({
        stage: "awaiting_approval",
        parameter_version: active.version,
        calculator_input: input,
        enrichment: { request: args.request, assumptions: args.assumptions ?? [], capacity_kl: args.capacityKl ?? null },
        calculator_output: output,
        review: result.review,
        authority: { ...result.authority, facts: result.facts },
        updated_at: now,
      })
      .eq("id", run.id);
    await db.from("ops_shadow_decisions").insert({ quote_run_id: run.id, authority_rule_id: result.authority.rule_id, system_decision: result.authority.rule_action });

    // Sending from the system is not built yet, so every quote lands in the inbox,
    // even one an auto-send rule would have let through (kept for shadow mode).
    const reasons =
      result.authority.decision === "auto_send"
        ? [`Matched "${result.authority.rule_name}", but sending from the system is not switched on yet`]
        : result.authority.reasons;
    {
      const { data: approval, error } = await db
        .from("ops_approvals")
        .insert({
          quote_run_id: run.id,
          status: "pending",
          reasons: [...reasons, ...(args.assumptions ?? []).map((a) => `Assumed: ${a}`)],
          total_incl_vat: result.summary.total_incl_vat,
          gp_pct: result.summary.gp_pct,
          gp_per_site_day: result.summary.gp_per_site_day,
          distance_km: result.summary.distance_km,
        })
        .select("id")
        .single();
      if (error) return await fail(`Could not add it to the approval inbox: ${error.message}`);
      return { runId: run.id, approvalId: approval.id as string, decision: result.authority.decision, reasons };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const { data: current } = await db.from("ops_quote_runs").select("stage").eq("id", run.id).maybeSingle();
    if (current?.stage !== "failed") await db.from("ops_quote_runs").update({ stage: "failed", error: message, updated_at: new Date().toISOString() }).eq("id", run.id);
    throw error;
  }
}
