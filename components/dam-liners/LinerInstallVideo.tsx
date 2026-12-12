/**
 * Silent motion graphic of the HDPE installation steps already described on
 * the page (made with HyperFrames; a drawn diagram, not footage).
 *
 * Server-rendered with a tiny inline script instead of a client component, so
 * it adds no JS chunk. Nothing is downloaded until it scrolls near the
 * viewport; it plays only while visible, never under prefers-reduced-motion
 * or Save-Data (the poster stays), and has a pause control because it loops
 * for longer than five seconds.
 */
const SRC = "/videos/hdpe-install-steps.mp4";
const POSTER = "/videos/hdpe-install-steps-poster.webp";

const SCRIPT = `(function(){var w=document.currentScript&&document.currentScript.previousElementSibling;if(!w)return;var v=w.querySelector("video"),b=w.querySelector("button");var c=navigator.connection;if(!v||!("IntersectionObserver" in window)||matchMedia("(prefers-reduced-motion: reduce)").matches||(c&&c.saveData))return;var held=false;b.hidden=false;function set(p){b.setAttribute("aria-label",p?"Play the installation animation":"Pause the installation animation");b.dataset.state=p?"paused":"playing"}set(false);b.addEventListener("click",function(){if(v.paused){held=false;v.play().catch(function(){});set(false)}else{held=true;v.pause();set(true)}});new IntersectionObserver(function(e){if(e[0].isIntersecting){if(!v.src)v.src=v.dataset.src;if(!held)v.play().catch(function(){})}else if(!v.paused)v.pause()},{rootMargin:"200px 0px",threshold:0.25}).observe(w)})();`;

export function LinerInstallVideo() {
  return (
    <>
      <div className="dt-install-video">
        <video
          className="dt-install-video__media"
          data-src={SRC}
          poster={POSTER}
          muted
          loop
          playsInline
          preload="none"
          width={1280}
          height={720}
          aria-label="Animated diagram of the six HDPE installation steps: assess the dam, prepare the subgrade, lay and weld the panels, test the seams, backfill the anchor trenches, fill and inspect."
        />
        <button type="button" className="dt-install-video__toggle" hidden data-state="playing">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
            <path className="dt-install-video__icon-pause" d="M4.5 3.5h2.5v9H4.5zM9 3.5h2.5v9H9z" />
            <path className="dt-install-video__icon-play" d="M5 3.5v9l7-4.5z" />
          </svg>
        </button>
      </div>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT }} />
    </>
  );
}
