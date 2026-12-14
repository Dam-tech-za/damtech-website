/**
 * Silent, looping motion graphic (a HyperFrames render; drawn diagrams, not
 * footage). Markup only: one small boot script in the root layout
 * (MotionGraphicBoot) starts every player. No client component, so no JS
 * chunk: a client component here pulled a shared form chunk into first-load
 * JS (+12 KB gz).
 *
 * Why a boot script in the layout and not one per player: an inline script
 * inside page content runs on a full page load but never after a client-side
 * navigation (Next swaps the page in without executing it), so videos stayed
 * on their poster when a visitor arrived by clicking a link. The layout's
 * script runs once per visit and watches for players added later.
 *
 * Behaviour: nothing is downloaded until a player nears the viewport; it plays
 * only while visible, never under prefers-reduced-motion or Save-Data (the
 * poster stays), and has a pause control because it loops for longer than
 * five seconds (WCAG 2.2.2). Source files live in docs/motion/.
 */
type MotionGraphicProps = {
  src: string;
  poster: string;
  /** What the animation shows, for screen readers. */
  label: string;
  /** Short name used in the pause/play button label, e.g. "installation animation". */
  name: string;
};

export function MotionGraphic({ src, poster, label, name }: MotionGraphicProps) {
  return (
    <div className="dt-install-video" data-motion-graphic="">
      <video
        className="dt-install-video__media"
        data-src={src}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        width={1280}
        height={720}
        aria-label={label}
      />
      <button
        type="button"
        className="dt-install-video__toggle"
        hidden
        data-state="playing"
        data-pause-label={`Pause the ${name}`}
        data-play-label={`Play the ${name}`}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
          <path className="dt-install-video__icon-pause" d="M4.5 3.5h2.5v9H4.5zM9 3.5h2.5v9H9z" />
          <path className="dt-install-video__icon-play" d="M5 3.5v9l7-4.5z" />
        </svg>
      </button>
    </div>
  );
}

/**
 * Starts every [data-motion-graphic] player on the page, now and after
 * client-side navigations. ~1 KB inline, runs once per full page load.
 */
export const MOTION_GRAPHIC_BOOT = `(function(){var c=navigator.connection,m=matchMedia("(prefers-reduced-motion: reduce)");if(!("IntersectionObserver" in window)||(c&&c.saveData))return;var io=new IntersectionObserver(function(es){es.forEach(function(e){var w=e.target,v=w.querySelector("video");if(!v)return;if(e.isIntersecting&&!m.matches){if(!v.getAttribute("src"))v.src=v.dataset.src;if(w.dataset.held!=="1"){v.muted=true;v.play().catch(function(){})}}else if(!v.paused)v.pause()})},{rootMargin:"200px 0px",threshold:0.25});function init(w){if(w.dataset.ready)return;w.dataset.ready="1";var v=w.querySelector("video"),b=w.querySelector("button");if(!v||!b)return;v.muted=true;v.defaultMuted=true;b.hidden=m.matches;function set(p){b.setAttribute("aria-label",p?b.dataset.playLabel:b.dataset.pauseLabel);b.dataset.state=p?"paused":"playing"}set(false);b.addEventListener("click",function(){if(m.matches)return;if(v.paused){w.dataset.held="0";v.muted=true;v.play().catch(function(){});set(false)}else{w.dataset.held="1";v.pause();set(true)}});io.observe(w)}function scan(){var l=document.querySelectorAll("[data-motion-graphic]:not([data-ready])");for(var i=0;i<l.length;i++)init(l[i])}m.addEventListener("change",function(){document.querySelectorAll("[data-motion-graphic][data-ready]").forEach(function(w){var v=w.querySelector("video"),b=w.querySelector("button");if(!v||!b)return;b.hidden=m.matches;io.unobserve(w);if(m.matches)v.pause();else io.observe(w)})});scan();document.addEventListener("DOMContentLoaded",scan);new MutationObserver(function(){if(document.querySelector("[data-motion-graphic]:not([data-ready])"))scan()}).observe(document.documentElement,{childList:true,subtree:true})})();`;

export function MotionGraphicBoot() {
  return <script dangerouslySetInnerHTML={{ __html: MOTION_GRAPHIC_BOOT }} />;
}
