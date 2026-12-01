/** Grey card skeleton shown at once while a page loads (better than a blank screen on a slow phone). */
export function CardSkeleton({ cards = 5, label = "Loading" }: { cards?: number; label?: string }) {
  return (
    <div className="admin-stack--page" aria-busy="true" aria-label={label}>
      <div className="admin-loading-title" aria-hidden />
      <div className="dt-skel" aria-hidden>
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="dt-skel__card">
            <span className="dt-skel__bar" />
            <span className="dt-skel__line dt-skel__line--wide" />
            <span className="dt-skel__line" />
          </div>
        ))}
      </div>
    </div>
  );
}
