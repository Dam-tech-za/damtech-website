"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import {
  ArrowRightIcon,
  CheckCircleIcon,
  InfoCircleIcon,
} from "@/components/icons/StrokeIcons";
import { PageSectionHeader } from "@/components/PageSectionHeader";
import { useTabIndicator } from "@/components/calculators/useTabIndicator";
import { useInvalidFieldCue } from "@/components/calculators/useInvalidFieldCue";
import { PublicRfqWizard } from "@/components/PublicRfqWizard";
import {
  CALCULATOR_FAQS,
  CALCULATOR_GUIDANCE_CHECKLIST,
  CALCULATORS,
  DEFAULT_CALCULATOR_ID,
  type CalculatorConfig,
  type CalculatorField,
} from "@/lib/calculators-config";
import {
  buildQuotePrefill,
  storeQuotePrefill,
} from "@/lib/calculator-rfq-prefill";
import { createCalculatorDraftAction } from "@/app/actions/create-calculator-draft";
import {
  calculateCalculator,
  type CalculatorResult,
} from "@/lib/calculators-logic";

const QUOTE_PREP_ID = "project-budget";

type CalculatorHubProps = {
  /** When a calculator draft was consumed server-side, open Quote Preparation. */
  initialCalculatorId?: string;
  initialCalculatorSource?: {
    calculatorType: string;
    inputs: Record<string, unknown>;
    results: Record<string, unknown>;
  } | null;
  draftError?: string | null;
  /**
   * Server-rendered content shown straight after the workspace (the page's SEO
   * intro and its H2s), so the tool comes first and the text stays in the HTML.
   */
  afterWorkspace?: ReactNode;
};

function buildDefaultValues(calculator: CalculatorConfig): Record<string, string> {
  return Object.fromEntries(
    calculator.fields.map((field) => [field.name, field.defaultValue ?? ""]),
  );
}

function FieldInfoTip({ text }: { text: string }) {
  const tipId = useId();

  return (
    <span className="calc-field-info">
      <button
        type="button"
        className="calc-field-info__trigger"
        aria-describedby={tipId}
        aria-label="More information"
      >
        <InfoCircleIcon className="calc-field-info__icon" />
      </button>
      <span id={tipId} role="tooltip" className="calc-field-info__popup">
        {text}
      </span>
    </span>
  );
}

function CalculatorFieldInput({
  field,
  value,
  onChange,
  error,
}: {
  field: CalculatorField;
  value: string;
  onChange: (name: string, value: string) => void;
  error?: string;
}) {
  const inputId = useId();
  const errorId = error ? `${inputId}-error` : undefined;
  const inputClassName = `form-input min-h-12${error ? " border-red-400 focus:border-red-500 focus:ring-red-200" : ""}`;

  const label = (
    <div className="calc-field-label">
      <label htmlFor={inputId} className="form-label">
        {field.label}
        {field.unit ? (
          <span className="ml-1 font-normal text-subtle">({field.unit})</span>
        ) : null}
      </label>
      {field.info ? <FieldInfoTip text={field.info} /> : null}
    </div>
  );

  if (field.type === "select") {
    return (
      <div className="form-field">
        {label}
        <select
          id={inputId}
          name={field.name}
          className={inputClassName}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          onChange={(event) => onChange(field.name, event.target.value)}
        >
          {field.options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {error ? (
          <p id={errorId} className="text-xs text-red-600" role="alert">
            {error}
          </p>
        ) : field.helperText ? (
          <p className="text-xs text-subtle">{field.helperText}</p>
        ) : null}
      </div>
    );
  }

  if (field.type === "textarea") {
    return (
      <div className="form-field">
        {label}
        <textarea
          id={inputId}
          name={field.name}
          className={`${inputClassName} min-h-24 resize-y`}
          placeholder={field.placeholder}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={errorId}
          onChange={(event) => onChange(field.name, event.target.value)}
        />
        {error ? (
          <p id={errorId} className="text-xs text-red-600" role="alert">
            {error}
          </p>
        ) : field.helperText ? (
          <p className="text-xs text-subtle">{field.helperText}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="form-field">
      {label}
      <input
        id={inputId}
        name={field.name}
        type={field.type}
        className={inputClassName}
        placeholder={field.placeholder}
        value={value}
        min={field.min}
        step={field.step ?? (field.type === "number" ? "any" : undefined)}
        aria-invalid={error ? true : undefined}
        aria-describedby={errorId}
        onChange={(event) => onChange(field.name, event.target.value)}
      />
      {error ? (
        <p id={errorId} className="text-xs text-red-600" role="alert">
          {error}
        </p>
      ) : field.helperText ? (
        <p className="text-xs text-subtle">{field.helperText}</p>
      ) : null}
    </div>
  );
}

function FixedAllowances({ fields }: { fields: CalculatorField[] }) {
  if (fields.length === 0) return null;

  return (
    <div className="calc-fixed-allowances" aria-label="Fixed planning allowances">
      <p className="calc-fixed-allowances__title">Included planning allowances</p>
      <p className="calc-fixed-allowances__intro">
        These Damtech defaults are applied automatically and cannot be edited here. Final
        values are confirmed during quote and site inspection.
      </p>
      <ul className="calc-fixed-allowances__list">
        {fields.map((field) => (
          <li key={field.name} className="calc-fixed-allowances__item">
            <span className="calc-fixed-allowances__label">
              {field.label}
              {field.info ? <FieldInfoTip text={field.info} /> : null}
            </span>
            <span className="calc-fixed-allowances__value">
              {field.defaultValue ?? "—"}
              {field.unit ? ` ${field.unit}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function CalculatorHub({
  initialCalculatorId,
  initialCalculatorSource = null,
  draftError = null,
  afterWorkspace = null,
}: CalculatorHubProps) {
  const router = useRouter();
  const startingId =
    initialCalculatorId &&
    CALCULATORS.some((calc) => calc.id === initialCalculatorId)
      ? initialCalculatorId
      : DEFAULT_CALCULATOR_ID;
  const [selectedId, setSelectedId] = useState(startingId);
  const tabListRef = useRef<HTMLDivElement>(null);
  const tabIndicatorRef = useTabIndicator(tabListRef, selectedId);
  const [formValues, setFormValues] = useState<Record<string, string>>(() =>
    buildDefaultValues(
      CALCULATORS.find((calc) => calc.id === startingId) ?? CALCULATORS[0]!,
    ),
  );
  const [result, setResult] = useState<CalculatorResult | null>(null);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [hasCalculated, setHasCalculated] = useState(false);
  // Bumped on each successful calculation to replay the result reveal (M13).
  const [calcRun, setCalcRun] = useState(0);
  // Bumped on each failed calculation to focus and shake invalid fields (M14).
  const [errorRun, setErrorRun] = useState(0);
  const calcFormRef = useRef<HTMLFormElement>(null);
  useInvalidFieldCue(calcFormRef, errorRun);
  const resultsTitleRef = useRef<HTMLHeadingElement>(null);

  // Single-column layout (below the 1024px two-column grid): the result sits
  // under the form, so after a valid calculation bring its heading into view.
  // scroll-padding-top on <html> keeps it clear of the header; reduced motion
  // jumps instead of animating.
  useEffect(() => {
    if (calcRun === 0) return;
    const title = resultsTitleRef.current;
    if (!title || !window.matchMedia("(max-width: 1023.98px)").matches) return;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frame = window.requestAnimationFrame(() => {
      title.focus({ preventScroll: true });
      title.scrollIntoView({ block: "start", behavior: reduceMotion ? "auto" : "smooth" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [calcRun]);
  const isQuotePreparation = selectedId === QUOTE_PREP_ID;

  const selectedCalculator =
    CALCULATORS.find((calc) => calc.id === selectedId) ?? CALCULATORS[0]!;

  const editableFields = selectedCalculator.fields.filter((field) => !field.fixed);
  const fixedFields = selectedCalculator.fields.filter((field) => field.fixed);

  const clearCalculationState = useCallback(() => {
    setResult(null);
    setCalcError(null);
    setFieldErrors({});
    setHasCalculated(false);
  }, []);

  const selectCalculator = useCallback(
    (id: string, scroll = false) => {
      const calculator = CALCULATORS.find((calc) => calc.id === id);
      if (!calculator) return;
      setSelectedId(id);
      setFormValues(buildDefaultValues(calculator));
      clearCalculationState();

      if (typeof window !== "undefined") {
        const nextHash = `#${id}`;
        if (window.location.hash !== nextHash) {
          window.history.replaceState(null, "", nextHash);
        }
      }

      if (scroll) {
        window.requestAnimationFrame(() => {
          window.setTimeout(() => {
            document
              .getElementById("calculator-workspace")
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          }, 40);
        });
      }
    },
    [clearCalculationState],
  );

  useEffect(() => {
    const applyHash = (scroll: boolean) => {
      const hash = window.location.hash.replace("#", "");
      // Draft-seeded Quote Preparation wins over a conflicting hash once.
      if (
        initialCalculatorId === QUOTE_PREP_ID &&
        initialCalculatorSource &&
        !hash
      ) {
        selectCalculator(QUOTE_PREP_ID, scroll);
        return;
      }
      if (hash && CALCULATORS.some((calc) => calc.id === hash)) {
        selectCalculator(hash, scroll);
      }
    };

    applyHash(Boolean(window.location.hash) || Boolean(initialCalculatorId));

    const onHashChange = () => applyHash(true);
    const onCustomSelect = (event: Event) => {
      const detail = (event as CustomEvent<{ id?: string; scroll?: boolean }>).detail;
      if (detail?.id) selectCalculator(detail.id, detail.scroll !== false);
    };

    window.addEventListener("hashchange", onHashChange);
    window.addEventListener("damtech:select-calculator", onCustomSelect);
    return () => {
      window.removeEventListener("hashchange", onHashChange);
      window.removeEventListener("damtech:select-calculator", onCustomSelect);
    };
  }, [selectCalculator, initialCalculatorId, initialCalculatorSource]);

  // Ensure hash reflects Quote Preparation when opened via draft.
  useEffect(() => {
    if (initialCalculatorId !== QUOTE_PREP_ID) return;
    if (typeof window === "undefined") return;
    if (window.location.hash !== `#${QUOTE_PREP_ID}`) {
      window.history.replaceState(null, "", `#${QUOTE_PREP_ID}`);
    }
  }, [initialCalculatorId]);

  const handleFieldChange = (name: string, value: string) => {
    setFormValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => {
      if (!current[name]) return current;
      const next = { ...current };
      delete next[name];
      return next;
    });
    if (hasCalculated) {
      setResult(null);
      setCalcError(null);
      setHasCalculated(false);
    }
  };

  const handleReset = () => {
    setFormValues(buildDefaultValues(selectedCalculator));
    clearCalculationState();
  };

  const valuesForQuote = () => ({
    ...buildDefaultValues(selectedCalculator),
    ...formValues,
    ...Object.fromEntries(
      fixedFields.map((field) => [field.name, field.defaultValue ?? ""]),
    ),
  });

  /** "Request a Quote" keeps its real /quote/ link; this only carries the estimate along. */
  const handOffToQuote = () => {
    if (!hasCalculated || !result || calcError) return;
    const prefill = buildQuotePrefill({
      calculatorId: selectedId,
      formValues: valuesForQuote(),
      result,
    });
    if (prefill) storeQuotePrefill(prefill);
  };

  /** Hand off planning figures into the Quote Preparation (#project-budget) wizard. */
  const goToQuotePreparation = async () => {
    const forQuote = valuesForQuote();
    const resultPayload =
      hasCalculated && result && !calcError ? result : null;
    const prefill = buildQuotePrefill({
      calculatorId: selectedId,
      formValues: forQuote,
      result: resultPayload,
    });
    if (prefill) storeQuotePrefill(prefill);

    const draftResult = await createCalculatorDraftAction({
      calculatorType: selectedId,
      inputs: Object.fromEntries(
        Object.entries(forQuote).map(([key, value]) => [key, value]),
      ),
      results: Object.fromEntries(
        Object.entries(resultPayload?.values ?? {}).map(([label, value]) => [
          label,
          value,
        ]),
      ),
    });

    if (!draftResult.ok) {
      selectCalculator(QUOTE_PREP_ID, true);
      return;
    }

    router.push(
      `/calculators/?draft=${encodeURIComponent(draftResult.token)}&tool=project-budget`,
    );
  };


  const handleCalculate = (event: React.FormEvent) => {
    event.preventDefault();
    // Ensure fixed defaults are always present in submitted values.
    const valuesWithFixed = {
      ...buildDefaultValues(selectedCalculator),
      ...formValues,
      ...Object.fromEntries(
        fixedFields.map((field) => [field.name, field.defaultValue ?? ""]),
      ),
    };
    const output = calculateCalculator(selectedId, valuesWithFixed);

    if ("error" in output) {
      setResult(null);
      setCalcError(output.error);
      setFieldErrors(output.fieldErrors ?? {});
      setHasCalculated(true);
      setErrorRun((run) => run + 1);
      return;
    }

    setCalcError(null);
    setFieldErrors({});
    setResult(output);
    setHasCalculated(true);
    setCalcRun((run) => run + 1);
  };

  const getResultValue = (label: string): string => {
    if (!result) return "—";
    const value = result.values[label];
    if (value === undefined || value === null) return "—";
    return String(value);
  };

  return (
    <>
      <section
        id="calculator-selector"
        className="calc-selector-section"
        aria-labelledby="calc-selector-heading"
      >
        <PageSectionHeader
          id="calc-selector-heading"
          eyebrow="SELECT A TOOL"
          title="Choose a Calculator"
          intro="Select a dam lining calculator, water storage tool or waterproofing estimator based on your project. Each tool provides preliminary planning estimates for farms, mines and properties across South Africa."
        />

        <div className="calc-selector-mobile mt-8 lg:hidden">
          <label htmlFor="calc-mobile-select" className="form-label">
            Calculator
          </label>
          <select
            id="calc-mobile-select"
            className="form-input min-h-12"
            value={selectedId}
            onChange={(event) => selectCalculator(event.target.value, true)}
          >
            {CALCULATORS.map((calc) => (
              <option key={calc.id} value={calc.id}>
                {calc.shortName} — {calc.bestFor}
              </option>
            ))}
          </select>
        </div>

        <div
          ref={tabListRef}
          className="calc-selector-grid calc-tabs mt-8 hidden lg:grid"
          role="tablist"
          aria-label="Calculator selection"
        >
          <span ref={tabIndicatorRef} className="calc-tabs__indicator" aria-hidden />
          {CALCULATORS.map((calc) => {
            const Icon = calc.icon;
            const isActive = calc.id === selectedId;
            return (
              <button
                key={calc.id}
                type="button"
                role="tab"
                id={`calc-tab-${calc.id}`}
                aria-selected={isActive}
                aria-controls="calculator-workspace"
                className={`calc-selector-card${isActive ? " calc-selector-card--active" : ""}`}
                onClick={() => selectCalculator(calc.id, true)}
              >
                <span className="calc-selector-card__icon-wrap" aria-hidden>
                  <Icon className="calc-selector-card__icon" />
                </span>
                <span className="calc-selector-card__name">{calc.shortName}</span>
                <span className="calc-selector-card__desc">{calc.description}</span>
                <span className="calc-selector-card__best-for">
                  Best for: {calc.bestFor}
                </span>
              </button>
            );
          })}
        </div>

        <div className="calc-selector-scroll mt-6 flex gap-3 overflow-x-auto pb-2 lg:hidden">
          {CALCULATORS.map((calc) => {
            const isActive = calc.id === selectedId;
            return (
              <button
                key={calc.id}
                type="button"
                className={`calc-selector-chip${isActive ? " calc-selector-chip--active" : ""}`}
                aria-pressed={isActive}
                onClick={() => selectCalculator(calc.id, true)}
              >
                {calc.shortName}
              </button>
            );
          })}
        </div>
      </section>

      <div
        className="calc-workspace mt-10 scroll-mt-[calc(var(--header-height)+1rem)]"
        role="region"
        aria-label={`${selectedCalculator.name} workspace`}
        id="calculator-workspace"
      >
        {isQuotePreparation ? (
          <div className="space-y-4">
            <div className="site-form-card">
              <h3 className="calc-workspace__title">{selectedCalculator.name}</h3>
              <p className="calc-workspace__desc">
                Complete this multi-step quote preparation so Damtech has your
                contact details, company information, site location, services and
                asset measurements for the admin RFQ inbox and confirmation emails.
              </p>
              <p className="mt-3 text-sm text-slate-600">
                Prefer a quicker form without assets?{" "}
                <Link href="/quote/" className="text-water hover:underline">
                  Request a simple quote
                </Link>
                .
              </p>
            </div>
            {draftError ? (
              <p className="form-error" role="alert">
                {draftError} You can still complete the form below.
              </p>
            ) : null}
            {initialCalculatorSource ? (
              <p
                className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-navy"
                role="status"
              >
                Calculator results were loaded securely for this session. Review
                assets and contact details before submitting.
              </p>
            ) : null}
            <PublicRfqWizard
              key={
                initialCalculatorSource
                  ? `draft-${initialCalculatorSource.calculatorType}`
                  : "quote-prep"
              }
              sourcePage="/calculators#project-budget"
              initialCalculatorSource={
                selectedId === QUOTE_PREP_ID ? initialCalculatorSource : null
              }
            />
          </div>
        ) : (
          <div className="calc-workspace__grid">
            <div className="calc-workspace__inputs site-form-card">
              <h3 className="calc-workspace__title">{selectedCalculator.name}</h3>
              <p className="calc-workspace__desc">
                {selectedCalculator.description}
              </p>

              <form
                ref={calcFormRef}
                className="mt-6 space-y-4"
                onSubmit={handleCalculate}
                noValidate
              >
                {calcError ? (
                  <p
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                    role="alert"
                  >
                    {calcError}
                  </p>
                ) : null}

                {editableFields.map((field) => (
                  <CalculatorFieldInput
                    key={field.name}
                    field={field}
                    value={formValues[field.name] ?? ""}
                    onChange={handleFieldChange}
                    error={fieldErrors[field.name]}
                  />
                ))}

                <FixedAllowances fields={fixedFields} />

                <div className="calc-workspace__actions">
                  <button
                    type="submit"
                    className="btn-primary min-h-12 w-full sm:w-auto"
                  >
                    Calculate Estimate
                  </button>
                  <button
                    type="button"
                    className="btn-secondary min-h-12 w-full sm:w-auto"
                    onClick={handleReset}
                  >
                    Reset
                  </button>
                </div>
              </form>
            </div>

            <aside
              className="calc-workspace__results"
              aria-live="polite"
              aria-atomic="true"
            >
              <div className="calc-results-card">
                <h3
                  ref={resultsTitleRef}
                  tabIndex={-1}
                  className="calc-results-card__title"
                >
                  Estimate Preview
                </h3>

                {!hasCalculated ? (
                  <p className="calc-results-card__hint">
                    Enter your project details and click Calculate Estimate.
                  </p>
                ) : calcError ? (
                  <p className="calc-results-card__hint text-red-700">
                    Correct the highlighted fields and calculate again.
                  </p>
                ) : result ? (
                  <p className="calc-results-card__status">
                    Preliminary planning estimate
                  </p>
                ) : null}

                <dl
                  key={calcRun}
                  className="calc-results-card__list"
                  data-reveal-run={calcRun > 0 && result ? "" : undefined}
                >
                  {selectedCalculator.resultLabels.map((label) => (
                    <div key={label} className="calc-results-card__item">
                      <dt className="calc-results-card__label">{label}</dt>
                      <dd className="calc-results-card__value">
                        {hasCalculated && result ? getResultValue(label) : "—"}
                      </dd>
                    </div>
                  ))}
                </dl>

                {result?.warnings && result.warnings.length > 0 ? (
                  <div className="calc-results-card__warnings mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2">
                    <p className="text-sm font-medium text-amber-900">Warnings</p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-amber-800">
                      {result.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {result?.assumptions && result.assumptions.length > 0 ? (
                  <div className="calc-results-card__assumptions mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                    <p className="text-sm font-medium text-slate-800">
                      Assumptions
                    </p>
                    <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-slate-600">
                      {result.assumptions.map((assumption) => (
                        <li key={assumption}>{assumption}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div className="calc-results-card__help">
                  <p className="text-sm font-medium text-navy">
                    How this estimate helps
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    {selectedCalculator.resultHelp}
                  </p>
                </div>

                <div className="calc-results-card__cta">
                  <Link
                    href="/quote/"
                    className="btn-primary min-h-12 w-full text-center"
                    onClick={handOffToQuote}
                  >
                    Request a Quote
                  </Link>
                  {hasCalculated && result && !calcError ? (
                    <p className="calc-results-card__handoff">
                      Your measurements and this estimate go with your request.
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className="calc-results-card__service-link"
                    onClick={() => void goToQuotePreparation()}
                  >
                    Continue in Quote Preparation
                    <ArrowRightIcon
                      className="ml-1 inline h-4 w-4"
                      aria-hidden
                    />
                  </button>
                  {selectedCalculator.relatedServiceHref.replace(/\/$/, "") ===
                  "/quote" ? null : (
                    <Link
                      href={selectedCalculator.relatedServiceHref}
                      className="calc-results-card__service-link"
                    >
                      {selectedCalculator.relatedServiceLabel}
                      <ArrowRightIcon
                        className="ml-1 inline h-4 w-4"
                        aria-hidden
                      />
                    </Link>
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>

      {afterWorkspace ? (
        <div className="calc-after-workspace mt-16">{afterWorkspace}</div>
      ) : null}

      <section className="calc-guidance mt-16" aria-labelledby="calc-guidance-heading">
        <div className="calc-guidance__grid">
          <div>
            <PageSectionHeader
              id="calc-guidance-heading"
              eyebrow="GUIDANCE"
              title="How to Use These Estimates"
            />
            <div className="calc-guidance__text space-y-4 text-body">
              <p>
                These calculators provide early planning estimates only. They help you prepare
                dimensions, water demand and material areas before requesting a dam lining quote
                or site inspection from Damtech.
              </p>
              <p>
                Final material quantities depend on site inspection, slopes, anchor trenches,
                overlaps, waste, access and supplier specifications. Irrigation and water
                requirement values depend on rainfall, crop type, soil, system efficiency and
                seasonal demand.
              </p>
              <p>
                Damtech can confirm requirements during quote and site inspection. For accurate
                dam liner material estimates, steel water tank sizing or waterproofing area
                calculations, send us your site photos and dimensions.
              </p>
              <p>
                Explore our{" "}
                <Link href="/dam-liners" className="text-water hover:underline">
                  dam lining services
                </Link>
                ,{" "}
                <Link href="/hdpe-dam-lining" className="text-water hover:underline">
                  HDPE dam lining
                </Link>{" "}
                and{" "}
                <Link href="/steel-water-storage-tanks" className="text-water hover:underline">
                  steel water tanks
                </Link>{" "}
                for more detail on Damtech solutions.
              </p>
            </div>
          </div>

          <div className="calc-guidance__checklist site-form-card">
            <h3 className="text-lg font-bold text-navy">Pre-quote checklist</h3>
            <ul className="mt-4 space-y-3">
              {CALCULATOR_GUIDANCE_CHECKLIST.map((item) => (
                <li key={item} className="flex items-start gap-3 text-sm text-slate-700">
                  <CheckCircleIcon
                    className="mt-0.5 h-5 w-5 shrink-0 text-water"
                    aria-hidden
                  />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="calc-disclaimer mt-12">
        <p>
          These calculators provide preliminary planning estimates only. Final material
          quantities, water storage requirements and installation recommendations must be
          confirmed by Damtech after reviewing site dimensions, site conditions, access,
          material specifications and project requirements.
        </p>
        <p className="mt-2">
          Calculator results are not engineering designs, legal water-use approvals or final
          quotations.
        </p>
      </div>

      <section className="calc-faq mt-16" aria-labelledby="calc-faq-heading">
        <PageSectionHeader
          id="calc-faq-heading"
          eyebrow="FAQ"
          title="Calculator FAQs"
          intro="Common questions about dam lining calculators, water storage estimates and quote preparation."
        />
        <dl className="calc-faq__list mt-8">
          {CALCULATOR_FAQS.map((faq) => (
            <div key={faq.question} className="calc-faq__item">
              <dt className="calc-faq__question">{faq.question}</dt>
              <dd className="calc-faq__answer">{faq.answer}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
