import { type RefObject, useEffect, useRef } from "react";

// M16: when the wizard stage changes, slide the new panel in from the
// direction of travel (forward from the right, back from the left) and move
// focus to its heading so keyboard and screen-reader users land on the new
// step. Transform/opacity only, via the Web Animations API, so nothing is
// remounted or delayed. Nothing runs on first render. Under
// prefers-reduced-motion the focus still moves but nothing slides.
export function useWizardStepCue(
  rootRef: RefObject<HTMLElement | null>,
  stage: number,
) {
  const previous = useRef<number | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = stage;
    if (before === null || before === stage) return;

    const panel = rootRef.current?.querySelector<HTMLElement>(
      ".rfq-wizard__panel",
    );
    if (!panel) return;

    const heading = panel.querySelector<HTMLElement>("h2");
    if (heading) {
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: false });
    }

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduceMotion || typeof panel.animate !== "function") return;

    const from = stage > before ? 16 : -16;
    panel.animate(
      [
        { opacity: 0.6, transform: `translateX(${from}px)` },
        { opacity: 1, transform: "translateX(0)" },
      ],
      { duration: 280, easing: "cubic-bezier(0.65, 0, 0.35, 1)" },
    );
  }, [rootRef, stage]);
}
