"use client";

import { clientUuid } from "@/lib/client-uuid";
import { checkRequiredFields } from "@/lib/form-required";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { submitSimpleQuote } from "@/app/actions/submit-simple-quote";
import { createRfqUploadUrlAction } from "@/app/actions/rfq-upload";
import {
  PROJECT_SCOPE_OPTIONS,
  PROJECT_SCOPE_REQUIRED_MESSAGE,
} from "@/lib/rfq/project-scope";
import {
  clearQuotePrefill,
  peekQuotePrefill,
  type QuotePrefill,
} from "@/lib/quote-prefill-storage";
import { BeginInvoiceRequestAnalytics } from "@/components/catalogue/CatalogueAnalytics";
import { RfqProductSummary } from "@/components/catalogue/RfqProductSummary";
import { pushCatalogueAnalytics } from "@/components/catalogue/pushCatalogueAnalytics";
import {
  buildCatalogueAnalyticsFromLine,
  CATALOGUE_ANALYTICS_EVENTS,
} from "@/lib/catalogue/analytics";
import {
  parseCatalogueQuantity,
  type CatalogueLineSnapshot,
} from "@/lib/catalogue";
import {
  MATERIAL_PREFERENCE_OPTIONS,
  PROVINCE_OPTIONS,
  SERVICE_OPTIONS,
  TIMEFRAME_OPTIONS,
} from "@/lib/form";
import { phoneTel, siteConfig, whatsAppUrl } from "@/lib/site";
import { appendLeadAttribution } from "@/lib/analytics/attribution-client";
import { pushDataLayerEvent, trackLeadSubmitted } from "@/lib/analytics/events";
import { rememberRfqSuccess } from "@/components/QuoteSuccessUpload";

type SimpleQuoteFormProps = {
  title?: string;
  subtitle?: string;
  sourcePage?: string;
  submitLabel?: string;
  id?: string;
  catalogueLine?: CatalogueLineSnapshot | null;
  /** Preselects the service dropdown (e.g. from `/quote/?service=…`). Must be a SERVICE_OPTIONS value. */
  defaultService?: string;
  /** Prefills the message (e.g. a PVC liner size sent from the shop). */
  defaultMessage?: string;
};

function Field({
  id,
  label,
  required,
  hint,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="form-field">
      <label htmlFor={id} className="form-label">
        {label}
        {required ? <span className="text-red-600"> *</span> : null}
      </label>
      {children}
      {hint ? <p id={`${id}-hint`} className="text-xs text-subtle">{hint}</p> : null}
    </div>
  );
}

function ProvinceSelect({ id, disabled }: { id: string; disabled: boolean }) {
  return (
    <select
      id={id}
      name="province"
      className="form-input"
      required
      disabled={disabled}
      defaultValue=""
    >
      <option value="" disabled>
        Select province
      </option>
      {PROVINCE_OPTIONS.map((province) => (
        <option key={province} value={province}>
          {province}
        </option>
      ))}
    </select>
  );
}

/** Same limits as the public upload page (`app/actions/rfq-upload.ts`). */
const MAX_SITE_FILES = 5;
const MAX_SITE_FILE_BYTES = 20 * 1024 * 1024;
const SITE_FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Upload site photos to the new RFQ. Never throws: returns how many failed. */
async function uploadSiteFiles(
  rfqId: string,
  token: string,
  files: File[],
  onProgress: (done: number) => void,
): Promise<number> {
  let failed = 0;
  // Loaded only when someone actually attaches files, so the form page stays light.
  const { createClient } = await import("@/lib/supabase/client");
  const supabase = createClient();
  for (const [index, file] of files.entries()) {
    onProgress(index);
    try {
      const prepared = await createRfqUploadUrlAction({
        rfqId,
        token,
        fileName: file.name,
        mimeType: file.type,
        fileSize: file.size,
        category: "site_photographs",
      });
      if (!prepared.ok) {
        failed += 1;
        continue;
      }
      const { error } = await supabase.storage
        .from("rfq-attachments")
        .uploadToSignedUrl(prepared.path, prepared.token, file);
      if (error) failed += 1;
    } catch {
      failed += 1;
    }
  }
  onProgress(files.length);
  return failed;
}

function setFieldValue(form: HTMLFormElement, name: string, value?: string) {
  if (!value) return;
  const field = form.elements.namedItem(name);
  if (
    (field instanceof HTMLInputElement ||
      field instanceof HTMLTextAreaElement ||
      field instanceof HTMLSelectElement) &&
    !field.value
  ) {
    field.value = value;
  }
}

function pushQuoteAnalytics(
  rfqNumber: string,
  catalogueLine?: CatalogueLineSnapshot | null,
  service?: string,
) {
  if (typeof window === "undefined") return;
  pushDataLayerEvent(CATALOGUE_ANALYTICS_EVENTS.rfqSubmitted, {
    rfq_channel: catalogueLine
      ? "catalogue_invoice_request"
      : "simple_public_rfq",
    rfq_number: rfqNumber,
  });
  if (catalogueLine) {
    // Catalogue requests already send generate_lead with ecommerce item data.
    const item = buildCatalogueAnalyticsFromLine(catalogueLine);
    pushCatalogueAnalytics(CATALOGUE_ANALYTICS_EVENTS.generateLead, item, {
      rfq_number: rfqNumber,
      page: window.location.pathname,
      page_path: window.location.pathname,
      service: catalogueLine.rfqService || "Shop",
    });
    return;
  }
  trackLeadSubmitted({ form: "simple_quote", service, rfqNumber });
}

export function SimpleQuoteForm({
  title = "Request Your Free Quote",
  subtitle = "Tell us about your project and we will respond within one business day.",
  sourcePage = "/quote",
  submitLabel = "Request a Free Quote",
  id = "simple-quote-form",
  catalogueLine = null,
  defaultService = "",
  defaultMessage,
}: SimpleQuoteFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [service, setService] = useState(catalogueLine?.rfqService ?? defaultService);
  const [formStartedAt] = useState(() => Date.now());
  const [submissionId] = useState(() => clientUuid());
  const [siteFiles, setSiteFiles] = useState<File[]>([]);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  // M19: set just before the redirect to the success page, so the button can
  // draw a check while the next page loads. Never delays the redirect.
  const [submitDone, setSubmitDone] = useState(false);
  const [prefill, setPrefill] = useState<QuotePrefill | null>(null);
  const [scope, setScope] = useState("");
  const [scopeInvalid, setScopeInvalid] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const isInvoiceRequest = Boolean(catalogueLine);

  const serviceHints = useMemo(() => {
    const lining =
      service.includes("liner") ||
      service === "Dam leak repair" ||
      service === "Reservoir repair";
    const tank = service === "Steel water tank";
    const waterproof =
      service === "Bitumen waterproofing" ||
      service === "Roof / home waterproofing";
    return { lining, tank, waterproof };
  }, [service]);

  // Calculator → quote handoff: the calculator stores its inputs and results in
  // sessionStorage (never the URL); fill the matching fields once, then forget them.
  useEffect(() => {
    if (isInvoiceRequest) return;
    const stored = peekQuotePrefill();
    if (!stored) return;
    clearQuotePrefill();
    const form = formRef.current;
    if (!form) return;
    // Reading browser storage after hydration is the point of this effect.
    /* eslint-disable react-hooks/set-state-in-effect */
    setPrefill(stored);
    if (stored.serviceRequired) setService((current) => current || stored.serviceRequired!);
    /* eslint-enable react-hooks/set-state-in-effect */
    setFieldValue(form, "projectSize", stored.projectSize);
    setFieldValue(form, "projectLocation", stored.projectLocation);
    setFieldValue(form, "province", stored.province);
    setFieldValue(form, "company", stored.company);
    setFieldValue(form, "message", stored.message);
    setFieldValue(form, "materialPreference", stored.materialPreference);
  }, [isInvoiceRequest]);

  // The lining / tank / waterproofing inputs only render once the prefilled
  // service is set, so fill them on the render after that.
  useEffect(() => {
    const form = formRef.current;
    if (!form || !prefill) return;
    if (serviceHints.lining) setFieldValue(form, "liningAreaValue", prefill.liningAreaM2);
    if (serviceHints.tank) setFieldValue(form, "tankCapacityKl", prefill.tankCapacityKl);
    if (serviceHints.waterproof) {
      setFieldValue(form, "waterproofingAreaM2", prefill.waterproofingAreaM2);
    }
  }, [prefill, serviceHints]);

  function clearPrefill() {
    const form = formRef.current;
    if (form && prefill) {
      // Only empty fields that still hold the prefilled value (not the user's edits).
      const filled: Record<string, string | undefined> = {
        projectSize: prefill.projectSize,
        projectLocation: prefill.projectLocation,
        message: prefill.message,
        materialPreference: prefill.materialPreference,
        liningAreaValue: prefill.liningAreaM2,
        tankCapacityKl: prefill.tankCapacityKl,
        waterproofingAreaM2: prefill.waterproofingAreaM2,
      };
      for (const [name, expected] of Object.entries(filled)) {
        if (!expected) continue;
        const field = form.elements.namedItem(name);
        if (
          (field instanceof HTMLInputElement ||
            field instanceof HTMLTextAreaElement ||
            field instanceof HTMLSelectElement) &&
          field.value === expected
        ) {
          field.value = "";
        }
      }
    }
    setPrefill(null);
  }

  function handleFilesChosen(list: FileList | null) {
    if (!list) return;
    const picked = [...siteFiles];
    const skipped: string[] = [];
    for (const file of Array.from(list)) {
      if (!SITE_FILE_TYPES.includes(file.type)) {
        skipped.push(`${file.name} (use JPG, PNG, WebP or PDF)`);
      } else if (file.size > MAX_SITE_FILE_BYTES) {
        skipped.push(`${file.name} (over 20 MB)`);
      } else if (picked.length >= MAX_SITE_FILES) {
        skipped.push(`${file.name} (5 files maximum)`);
      } else {
        picked.push(file);
      }
    }
    setSiteFiles(picked);
    setFileNote(skipped.length ? `Not added: ${skipped.join(", ")}.` : null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSubmitDone(false);
    const form = event.currentTarget;
    const missing = checkRequiredFields(form);
    if (missing) {
      setError(missing);
      return;
    }
    // Radios are checked here rather than with `required`, so the shared
    // checker does not list each option as a separate missing field.
    if (!isInvoiceRequest && !scope) {
      setScopeInvalid(true);
      setError(PROJECT_SCOPE_REQUIRED_MESSAGE);
      form.querySelector<HTMLInputElement>('input[name="projectScope"]')?.focus();
      return;
    }
    const formData = new FormData(form);
    appendLeadAttribution(formData);

    startTransition(async () => {
      const result = await submitSimpleQuote(formData, sourcePage);
      if (!result.success) {
        setError(result.error);
        return;
      }

      if (result.deliveryMode === "fallback") {
        router.push(
          `/quote/fallback/?incident=${encodeURIComponent(result.incidentId)}`,
        );
        return;
      }

      const submittedLine =
        catalogueLine
          ? {
              ...catalogueLine,
              quantity: parseCatalogueQuantity(
                String(formData.get("quantity") ?? catalogueLine.quantity),
              ),
            }
          : null;
      pushQuoteAnalytics(
        result.rfqNumber,
        submittedLine,
        String(formData.get("serviceRequired") ?? ""),
      );
      // Site photos go up before the success page, using the same signed-upload
      // path as the upload page. A failed upload never blocks the enquiry.
      if (siteFiles.length > 0 && result.rfqId && result.uploadToken !== "spam") {
        await uploadSiteFiles(result.rfqId, result.uploadToken, siteFiles, setUploadProgress);
      }
      // Upload token travels via sessionStorage, never the URL (analytics records URLs).
      rememberRfqSuccess(result.rfqNumber, result.uploadToken);
      setSubmitDone(true);
      const params = new URLSearchParams({ ref: result.rfqNumber });
      if (isInvoiceRequest) params.set("flow", "invoice");
      router.push(`/quote/success/?${params.toString()}`);
    });
  }

  return (
    <div className="site-form-card relative">
      {catalogueLine ? (
        <BeginInvoiceRequestAnalytics line={catalogueLine} />
      ) : null}
      <h2 className="section-heading !mt-0">
        {isInvoiceRequest ? "Request an invoice" : title}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-slate-600 sm:text-base">
        {isInvoiceRequest
          ? "Add this fixed-price supply-only kit to your RFQ. Damtech will confirm transport and send an invoice."
          : subtitle}
      </p>
      {isInvoiceRequest ? null : (
        <p className="mt-2 text-sm text-slate-600">
          You do not need exact measurements — approximate details are enough to
          start.
        </p>
      )}

      {prefill ? (
        <div className="dt-quote-prefill" role="status">
          <p className="dt-quote-prefill__label">From your {prefill.sourceCalculatorName}</p>
          <p className="dt-quote-prefill__text">
            <span className="dt-quote-prefill__value">
              {[prefill.projectSize, prefill.projectLocation].filter(Boolean).join(" · ") ||
                "Your calculator inputs and results are in the message below."}
            </span>{" "}
            <span className="dt-quote-prefill__hint">Check the fields below and add anything else.</span>
          </p>
          <button type="button" className="dt-quote-prefill__clear" onClick={clearPrefill}>
            Clear
          </button>
        </div>
      ) : null}

      <form
        ref={formRef}
        id={id}
        onSubmit={handleSubmit}
        className="mt-6 space-y-6"
        noValidate
      >
        <input type="hidden" name="submissionId" value={submissionId} />
        <input type="hidden" name="formStartedAt" value={String(formStartedAt)} />
        <div
          aria-hidden
          className="absolute -left-[9999px] h-0 w-0 overflow-hidden opacity-0"
        >
          <label htmlFor={`${id}-website`}>Website</label>
          <input
            id={`${id}-website`}
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            defaultValue=""
          />
        </div>

        <Field id={`${id}-name`} label="Name" required>
          <input
            id={`${id}-name`}
            required
            name="name"
            type="text"
            autoComplete="name"
            className="form-input"
            disabled={isPending}
          />
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field id={`${id}-email`} label="Email" required>
            <input
              id={`${id}-email`}
              name="email"
              type="email"
              required
              autoComplete="email"
              className="form-input"
              disabled={isPending}
            />
          </Field>
          <Field id={`${id}-phone`} label="Phone">
            <input
              id={`${id}-phone`}
              name="phone"
              type="tel"
              autoComplete="tel"
              className="form-input"
              disabled={isPending}
            />
          </Field>
        </div>

        {catalogueLine ? <RfqProductSummary line={catalogueLine} /> : null}

        <Field id={`${id}-service`} label="Service required" required>
          {catalogueLine ? (
            <>
              <input
                type="hidden"
                name="serviceRequired"
                value={catalogueLine.rfqService}
              />
              <input
                id={`${id}-service`}
                className="form-input bg-slate-50"
                value={catalogueLine.rfqService}
                readOnly
                aria-readonly="true"
              />
            </>
          ) : (
            <select
              id={`${id}-service`}
              required
              name="serviceRequired"
              className="form-input"
              disabled={isPending}
              value={service}
              onChange={(e) => setService(e.target.value)}
            >
              <option value="" disabled>
                Select a service
              </option>
              {SERVICE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          )}
        </Field>

        {isInvoiceRequest ? null : (
          <fieldset
            className="dt-quote-scope"
            aria-invalid={scopeInvalid || undefined}
          >
            <legend id={`${id}-scope-label`} className="form-label">
              Supply or supply and install?
              <span className="text-red-600"> *</span>
            </legend>
            <div
              className="dt-quote-scope__options"
              role="radiogroup"
              aria-labelledby={`${id}-scope-label`}
              aria-required="true"
              aria-describedby={scopeInvalid ? `${id}-scope-error` : undefined}
            >
              {PROJECT_SCOPE_OPTIONS.map((option) => (
                <label key={option} className="dt-quote-scope__option">
                  <input
                    type="radio"
                    name="projectScope"
                    value={option}
                    checked={scope === option}
                    onChange={() => {
                      setScope(option);
                      setScopeInvalid(false);
                    }}
                    disabled={isPending}
                  />
                  <span>{option}</span>
                </label>
              ))}
            </div>
            {scopeInvalid ? (
              <p id={`${id}-scope-error`} className="dt-quote-scope__error">
                {PROJECT_SCOPE_REQUIRED_MESSAGE}
              </p>
            ) : null}
          </fieldset>
        )}

        {isInvoiceRequest ? (
          <>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field id={`${id}-province`} label="Province" required>
                <ProvinceSelect id={`${id}-province`} disabled={isPending} />
              </Field>
              <Field id={`${id}-town`} label="Town / project location" required>
                <input
                  id={`${id}-town`}
                  name="town"
                  type="text"
                  required
                  placeholder="Town or nearest town"
                  className="form-input"
                  disabled={isPending}
                />
              </Field>
            </div>
            <Field
              id={`${id}-delivery`}
              label="Delivery address or delivery location"
              required
              hint="Needed so Damtech can calculate transport. Transport is excluded from the kit price."
            >
              <textarea
                id={`${id}-delivery`}
                aria-describedby={`${id}-delivery-hint`}
                name="deliveryAddress"
                required
                rows={3}
                placeholder="Farm name, street, GPS or site access notes"
                className="form-input"
                disabled={isPending}
              />
            </Field>
          </>
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field id={`${id}-province`} label="Province" required>
                <ProvinceSelect id={`${id}-province`} disabled={isPending} />
              </Field>
              <Field id={`${id}-location`} label="Town / site location">
                <input
                  id={`${id}-location`}
                  name="projectLocation"
                  type="text"
                  placeholder="Town, district or farm name"
                  className="form-input"
                  disabled={isPending}
                />
              </Field>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field
                id={`${id}-size`}
                label="Approximate size"
                hint="A rough figure is fine."
              >
                <input
                  id={`${id}-size`}
                  aria-describedby={`${id}-size-hint`}
                  name="projectSize"
                  type="text"
                  placeholder="e.g. 5 000 m² liner or 250 kL tank"
                  className="form-input"
                  disabled={isPending}
                />
              </Field>
              <Field id={`${id}-material`} label="Material preference">
                <select
                  id={`${id}-material`}
                  name="materialPreference"
                  className="form-input"
                  disabled={isPending}
                  defaultValue=""
                >
                  <option value="">Not sure yet</option>
                  {/* "Not sure yet" above covers "Unsure"; the server still accepts it. */}
                  {MATERIAL_PREFERENCE_OPTIONS.filter((option) => option !== "Unsure").map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="grid gap-6 sm:grid-cols-2">
              <Field id={`${id}-timeframe`} label="Preferred timeframe">
                <select
                  id={`${id}-timeframe`}
                  name="preferredTimeframe"
                  className="form-input"
                  disabled={isPending}
                  defaultValue=""
                >
                  <option value="">Select timeframe</option>
                  {TIMEFRAME_OPTIONS.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id={`${id}-assets`} label="Approximate number of dams / tanks">
                <input
                  id={`${id}-assets`}
                  name="numberOfAssetsEstimate"
                  type="number"
                  min={1}
                  max={999}
                  step={1}
                  className="form-input"
                  disabled={isPending}
                />
              </Field>
            </div>
          </>
        )}

        {serviceHints.lining ? (
          <div className="grid gap-6 sm:grid-cols-3">
            <Field id={`${id}-dam-type`} label="Dam / reservoir type">
              <input
                id={`${id}-dam-type`}
                name="damType"
                type="text"
                placeholder="Earth dam, concrete, etc."
                className="form-input"
                disabled={isPending}
              />
            </Field>
            <Field id={`${id}-lining-area`} label="Approx lining area">
              <input
                id={`${id}-lining-area`}
                name="liningAreaValue"
                type="text"
                className="form-input"
                disabled={isPending}
              />
            </Field>
            <Field id={`${id}-lining-unit`} label="Area unit">
              <select
                id={`${id}-lining-unit`}
                name="liningAreaUnit"
                className="form-input"
                disabled={isPending}
                defaultValue="m2"
              >
                <option value="m2">m²</option>
                <option value="ha">ha</option>
              </select>
            </Field>
          </div>
        ) : null}

        {serviceHints.tank ? (
          <Field id={`${id}-tank-kl`} label="Approx tank capacity (kL)">
            <input
              id={`${id}-tank-kl`}
              name="tankCapacityKl"
              type="text"
              placeholder="e.g. 250"
              className="form-input"
              disabled={isPending}
            />
          </Field>
        ) : null}

        {serviceHints.waterproof ? (
          <div className="grid gap-6 sm:grid-cols-2">
            <Field id={`${id}-wp-area`} label="Approx waterproofing area (m²)">
              <input
                id={`${id}-wp-area`}
                name="waterproofingAreaM2"
                type="text"
                className="form-input"
                disabled={isPending}
              />
            </Field>
            <Field id={`${id}-surface`} label="Surface type">
              <input
                id={`${id}-surface`}
                name="surfaceType"
                type="text"
                placeholder="Roof, foundation, podium…"
                className="form-input"
                disabled={isPending}
              />
            </Field>
          </div>
        ) : null}

        <Field
          id={`${id}-message`}
          label="Message / project description"
          required
          hint="Site access, timing, known issues — anything that helps us prepare a quote."
        >
          <textarea
            id={`${id}-message`}
            aria-describedby={`${id}-message-hint`}
            name="message"
            required
            rows={4}
            defaultValue={
              isInvoiceRequest
                ? "Please confirm transport and send an invoice for this supply-only kit. Installation is not included unless quoted separately."
                : defaultMessage
            }
            placeholder="Describe your dam, tank or waterproofing requirements."
            className="form-input"
            disabled={isPending}
          />
        </Field>

        <div className="dt-quote-files">
          <label htmlFor={`${id}-files`} className="form-label">
            Site photos or drawings <span className="dt-quote-files__optional">optional</span>
          </label>
          <p id={`${id}-files-hint`} className="dt-quote-files__hint">
            Up to 5 files: JPG, PNG, WebP or PDF, 20 MB each. Photos of the dam,
            tank or roof help us quote faster.
          </p>
          <input
            ref={fileInputRef}
            id={`${id}-files`}
            aria-describedby={`${id}-files-hint`}
            type="file"
            multiple
            accept={SITE_FILE_TYPES.join(",")}
            className="dt-quote-files__input"
            disabled={isPending || siteFiles.length >= MAX_SITE_FILES}
            onChange={(event) => handleFilesChosen(event.target.files)}
          />
          {siteFiles.length > 0 ? (
            <ul className="dt-quote-files__list">
              {siteFiles.map((file, index) => (
                <li key={`${file.name}-${index}`}>
                  <span className="dt-quote-files__name">{file.name}</span>
                  <span className="dt-quote-files__size">{formatBytes(file.size)}</span>
                  <button
                    type="button"
                    className="dt-quote-files__remove"
                    disabled={isPending}
                    onClick={() => setSiteFiles((files) => files.filter((_, i) => i !== index))}
                    aria-label={`Remove ${file.name}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {fileNote ? (
            <p className="dt-quote-files__note" role="status">
              {fileNote}
            </p>
          ) : null}
        </div>

        <details className="dt-quote-more">
          <summary className="dt-quote-more__summary">
            <span>More details (optional)</span>
            <span className="dt-quote-more__meta">
              {isInvoiceRequest ? "Company, material, timeframe" : "Company, farm or organisation"}
            </span>
          </summary>
          <div className="dt-quote-more__body">
            <Field id={`${id}-company`} label="Company / farm / organisation">
              <input
                id={`${id}-company`}
                name="company"
                type="text"
                autoComplete="organization"
                className="form-input"
                disabled={isPending}
              />
            </Field>

            {isInvoiceRequest ? (
              <div className="grid gap-6 sm:grid-cols-2">
                <Field id={`${id}-material`} label="Material preference">
                  <select
                    id={`${id}-material`}
                    name="materialPreference"
                    className="form-input"
                    disabled={isPending}
                    defaultValue=""
                  >
                    <option value="">Not sure yet</option>
                    {/* "Not sure yet" above covers "Unsure"; the server still accepts it. */}
                    {MATERIAL_PREFERENCE_OPTIONS.filter((option) => option !== "Unsure").map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field id={`${id}-timeframe`} label="Preferred timeframe">
                  <select
                    id={`${id}-timeframe`}
                    name="preferredTimeframe"
                    className="form-input"
                    disabled={isPending}
                    defaultValue=""
                  >
                    <option value="">Select timeframe</option>
                    {TIMEFRAME_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
            ) : null}
          </div>
        </details>

        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}

        <div>
          <p className="text-sm leading-relaxed text-slate-700">
            Your details are only used to respond to your enquiry. Exact site
            measurements are confirmed later by Damtech — you do not need them to
            request a quote.{" "}
            <Link
              href="/calculators/#project-budget"
              className="underline hover:text-navy"
            >
              Or request a detailed quote
            </Link>
            .
          </p>
          <Link
            href="/privacy/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center text-sm font-semibold text-navy underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2"
          >
            Privacy policy (opens in a new tab)
          </Link>
        </div>

        <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="submit"
            className="btn-primary min-h-11 w-full sm:w-auto disabled:opacity-60"
            disabled={isPending}
          >
            {submitDone ? (
              <svg
                className="dt-submit-check"
                viewBox="0 0 16 16"
                width="16"
                height="16"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M3 8.5 6.5 12 13 4.5" pathLength={1} />
              </svg>
            ) : null}
            {uploadProgress !== null && uploadProgress < siteFiles.length
              ? `Uploading ${uploadProgress + 1} of ${siteFiles.length}…`
              : isPending
              ? (
                  // Same text as before ("Submitting..."); the dots are real
                  // characters so the accessible name does not change.
                  <span>
                    Submitting
                    <span className="dt-submit-dots" data-done={submitDone ? "" : undefined}>
                      <span>.</span>
                      <span>.</span>
                      <span>.</span>
                    </span>
                  </span>
                )
              : isInvoiceRequest
                ? "Submit invoice request"
                : submitLabel}
          </button>
          <p className="text-sm text-slate-600">
            Or call{" "}
            <a
              href={`tel:${phoneTel}`}
              className="font-semibold text-water hover:text-navy"
            >
              {siteConfig.phone}
            </a>
            {" · "}
            <a
              href={whatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-water hover:text-navy"
            >
              WhatsApp
            </a>
          </p>
        </div>
      </form>
    </div>
  );
}
