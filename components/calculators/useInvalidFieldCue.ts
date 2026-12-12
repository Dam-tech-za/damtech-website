import { type RefObject, useEffect } from "react";

// M14: after a failed calculate, move focus to the first invalid field and
// give each invalid field one short horizontal shake. Transform only, run
// via the Web Animations API so inputs are never remounted (focus and
// typed values stay put). No shake under prefers-reduced-motion; the red
// border and error text carry the message on their own.
const SHAKE: Keyframe[] = [
  { transform: "translateX(0)" },
  { transform: "translateX(-4px)" },
  { transform: "translateX(4px)" },
  { transform: "translateX(-2px)" },
  { transform: "translateX(0)" },
];

export function useInvalidFieldCue(
  formRef: RefObject<HTMLFormElement | null>,
  errorRun: number,
) {
  useEffect(() => {
    if (errorRun === 0) return;
    const form = formRef.current;
    if (!form) return;

    const invalid = Array.from(
      form.querySelectorAll<HTMLElement>('[aria-invalid="true"]'),
    );
    if (invalid.length === 0) return;

    invalid[0]!.focus({ preventScroll: false });

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduceMotion || typeof invalid[0]!.animate !== "function") return;

    for (const field of invalid) {
      field.animate(SHAKE, { duration: 300, easing: "ease-in-out" });
    }
  }, [formRef, errorRun]);
}
