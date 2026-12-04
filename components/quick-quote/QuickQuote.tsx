"use client";

import { useState } from "react";
import { SimpleQuoteForm } from "@/components/SimpleQuoteForm";
import { QUICK_QUOTE_SERVICES, type QuickQuoteService } from "@/lib/rfq/quick-quote";

/** Step 1: choose a service. Step 2: the standard quote form, service preselected. */
export function QuickQuote({ initial }: { initial: QuickQuoteService | null }) {
  const [chosen, setChosen] = useState<QuickQuoteService | null>(initial);

  if (!chosen) {
    return (
      <div className="dt-quick-quote">
        <h1 className="dt-quick-quote__title">Request Quote</h1>
        <p className="dt-quick-quote__lead">What do you need a quote for?</p>
        <ul className="dt-quick-quote__grid">
          {QUICK_QUOTE_SERVICES.map((s) => (
            <li key={s.id}>
              <button type="button" className="dt-quick-quote__block" onClick={() => setChosen(s)}>
                <span className="dt-quick-quote__block-title">{s.title}</span>
                <span className="dt-quick-quote__block-text">{s.blurb}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="dt-quick-quote">
      <h1 className="dt-quick-quote__title">Request Quote</h1>
      <button type="button" className="dt-quick-quote__back" onClick={() => setChosen(null)}>
        ← {chosen.title} · change
      </button>
      <SimpleQuoteForm
        key={chosen.id}
        id="quick-quote-form"
        title="Your details"
        subtitle="Your email and location are enough to start."
        sourcePage="/rq"
        submitLabel="Send my request"
        defaultService={chosen.service}
      />
    </div>
  );
}
