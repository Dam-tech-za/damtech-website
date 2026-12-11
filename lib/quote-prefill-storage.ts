import type { ServiceOption } from "@/lib/form";

// Session storage for the calculator -> /quote/ handoff. Kept apart from
// calculator-rfq-prefill.ts so the quote form does not ship the calculator
// config just to read one sessionStorage key.

export const QUOTE_PREFILL_STORAGE_KEY = "damtech.quotePrefill";

export type QuotePrefill = {
  serviceRequired?: ServiceOption;
  projectSize?: string;
  projectLocation?: string;
  province?: string;
  company?: string;
  message: string;
  sourceCalculatorId: string;
  sourceCalculatorName: string;
  /** One of MATERIAL_PREFERENCE_OPTIONS, only when the calculator chose or implies it. */
  materialPreference?: string;
  /** Plain numbers (no units, "." decimal) for the service-specific inputs. */
  liningAreaM2?: string;
  tankCapacityKl?: string;
  waterproofingAreaM2?: string;
  /** Structured calculator data for RFQ import (JSON string for form hidden field). */
  calculatorJson?: string;
};

export function storeQuotePrefill(prefill: QuotePrefill): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      QUOTE_PREFILL_STORAGE_KEY,
      JSON.stringify(prefill),
    );
  } catch {
    // Ignore quota / private-mode failures — user can still open /quote manually.
  }
}

export function peekQuotePrefill(): QuotePrefill | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(QUOTE_PREFILL_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuotePrefill;
    if (!parsed || typeof parsed.message !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function clearQuotePrefill(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(QUOTE_PREFILL_STORAGE_KEY);
  } catch {
    // Ignore storage failures.
  }
}
