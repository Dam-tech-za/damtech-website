/**
 * Silent, looping motion graphic (a HyperFrames render; drawn diagrams, not
 * footage). Server-rendered with a tiny inline script instead of a client
 * component, so it adds no JS chunk: a client component here pulled a shared
 * form chunk into first-load JS (+12 KB gz).
 *
 * Nothing is downloaded until it scrolls near the viewport; it plays only
 * while visible, never under prefers-reduced-motion or Save-Data (the poster
 * stays), and has a pause control because it loops for longer than five
 * seconds (WCAG 2.2.2). Source files live in docs/motion/.
 */
type MotionGraphicProps = {
  src: string;
  poster: string;
  /** What the animation shows, for screen readers. */
  label: string;
  /** Short name used in the pause/play button label, e.g. "installation animation". */
  name: string;
};

function script(name: string): string {
  const pause = JSON.stringify(`Pause the ${name}`);
  const play = JSON.stringify(`Play the ${name}`);
  return `(function(){var w=document.currentScript&&document.currentScript.previousElementSibling;if(!w)return;var v=w.querySelector("video"),b=w.querySelector("button");var c=navigator.connection;if(!v||!("IntersectionObserver" in window)||matchMedia("(prefers-reduced-motion: reduce)").matches||(c&&c.saveData))return;var held=false;b.hidden=false;function set(p){b.setAttribute("aria-label",p?${play}:${pause});b.dataset.state=p?"paused":"playing"}set(false);b.addEventListener("click",function(){if(v.paused){held=false;v.play().catch(function(){});set(false)}else{held=true;v.pause();set(true)}});new IntersectionObserver(function(e){if(e[0].isIntersecting){if(!v.src)v.src=v.dataset.src;if(!held)v.play().catch(function(){})}else if(!v.paused)v.pause()},{rootMargin:"200px 0px",threshold:0.25}).observe(w)})();`;
}

export function MotionGraphic({ src, poster, label, name }: MotionGraphicProps) {
  return (
    <>
      <div className="dt-install-video">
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
        <button type="button" className="dt-install-video__toggle" hidden data-state="playing">
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
            <path className="dt-install-video__icon-pause" d="M4.5 3.5h2.5v9H4.5zM9 3.5h2.5v9H9z" />
            <path className="dt-install-video__icon-play" d="M5 3.5v9l7-4.5z" />
          </svg>
        </button>
      </div>
      <script dangerouslySetInnerHTML={{ __html: script(name) }} />
    </>
  );
}
