"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { changeStageAction, updateNextActionAction } from "@/app/admin/operations/actions";
import { AdminActionForm, AdminCheckbox, AdminDateInput, AdminField, AdminInput, AdminSubmitButton } from "@/components/admin/ui";

type Props = {
  projectId: string;
  stageLabel: string;
  stageColour: string;
  /** Stages after the current one on this project's path, in order. */
  nextStages: { value: string; label: string }[];
  fromAwaitingDeposit: boolean;
  canEdit: boolean;
  nextAction: string | null;
  nextActionDue: string | null;
  needsReview: boolean;
  bookHref: string;
  /** Only for roles that may see customer contacts (never crew). */
  contact: { name: string | null; tel: string; whatsapp: string } | null;
};

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div className="dt-sheet" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" className="dt-sheet__backdrop" aria-label="Close" onClick={onClose} />
      <div className="dt-sheet__panel">
        <div className="dt-sheet__head">
          <h2>{title}</h2>
          <button type="button" className="dt-sheet__close" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Phones only (CSS hides it from 768 px): stage pill and big buttons on top of
 * the project page. Move stage and Next action open bottom sheets that post to
 * the same server actions as the desktop page, so all checks still apply.
 */
export function PhoneProjectActions(props: Props) {
  const [sheet, setSheet] = useState<"none" | "stage" | "next">("none");
  const close = () => setSheet("none");

  return (
    <div className="dt-pactions dt-phone-only">
      <span className="dt-stagepill" style={{ background: props.stageColour }}>
        {props.stageLabel}
      </span>
      <div className="dt-pactions__grid">
        {props.canEdit && props.nextStages.length ? (
          <button type="button" className="dt-bigbtn" onClick={() => setSheet("stage")}>
            Move stage
          </button>
        ) : null}
        {props.canEdit ? (
          <button type="button" className="dt-bigbtn" onClick={() => setSheet("next")}>
            Next action
          </button>
        ) : null}
        {props.canEdit ? (
          <Link href={props.bookHref} className="dt-bigbtn">
            {props.needsReview ? "Review project" : "Book crew"}
          </Link>
        ) : null}
        {props.contact ? (
          <>
            <a href={props.contact.tel} className="dt-bigbtn">
              Call{props.contact.name ? ` ${props.contact.name.split(" ")[0]}` : ""}
            </a>
            <a href={props.contact.whatsapp} className="dt-bigbtn" target="_blank" rel="noopener noreferrer">
              WhatsApp
            </a>
          </>
        ) : null}
      </div>

      {sheet === "stage" ? (
        <Sheet title="Move stage" onClose={close}>
          {props.nextStages.map((s) => (
            <AdminActionForm key={s.value} action={changeStageAction} className="dt-sheet__form">
              <input type="hidden" name="id" value={props.projectId} />
              <input type="hidden" name="stage" value={s.value} />
              {props.fromAwaitingDeposit ? <AdminCheckbox name="allow_without_deposit" label="Proceed without a deposit (agreed with the customer)" /> : null}
              <AdminSubmitButton pendingLabel="Moving…">Move to {s.label}</AdminSubmitButton>
            </AdminActionForm>
          ))}
          <p className="dt-muted">Payment never changes the stage.</p>
        </Sheet>
      ) : null}

      {sheet === "next" ? (
        <Sheet title="Next action" onClose={close}>
          <AdminActionForm action={updateNextActionAction} className="dt-sheet__form">
            <input type="hidden" name="id" value={props.projectId} />
            <AdminField label="What happens next" htmlFor="pnext">
              <AdminInput id="pnext" name="next_action" defaultValue={props.nextAction ?? ""} maxLength={500} />
            </AdminField>
            <AdminField label="By" htmlFor="pnext-due">
              <AdminDateInput id="pnext-due" name="next_action_due" defaultValue={props.nextActionDue ?? ""} />
            </AdminField>
            <AdminSubmitButton>Save</AdminSubmitButton>
          </AdminActionForm>
        </Sheet>
      ) : null}
    </div>
  );
}
