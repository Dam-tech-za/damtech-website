import { MotionGraphic } from "@/components/MotionGraphic";

/** HDPE installation steps animation on /hdpe-dam-lining/ (source: docs/motion/hdpe-install-steps/). */
export function LinerInstallVideo() {
  return (
    <MotionGraphic
      src="/videos/hdpe-install-steps.mp4"
      poster="/videos/hdpe-install-steps-poster.webp"
      name="installation animation"
      label="Animated diagram of the six HDPE installation steps: assess the dam, prepare the subgrade, lay and weld the panels, test the seams, backfill the anchor trenches, fill and inspect."
    />
  );
}
