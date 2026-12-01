import Link from "next/link";
import { saTime } from "@/lib/operations/calendar";
import { stageColour } from "@/lib/mobile/scope";
import type { PhoneBooking } from "@/lib/mobile/today-store";

const DAY = new Intl.DateTimeFormat("en-ZA", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Phone calendar: bookings day by day for 14 days, with Week / Month toggles. */
export function AgendaView({
  days,
  today,
  weekHref,
  monthHref,
  prevHref,
  nextHref,
}: {
  days: { date: string; bookings: PhoneBooking[] }[];
  today: string;
  weekHref: string;
  monthHref: string;
  prevHref: string;
  nextHref: string;
}) {
  const empty = days.every((d) => d.bookings.length === 0);
  return (
    <div className="dt-agenda">
      <nav className="dt-viewtoggle" aria-label="Calendar view">
        <span aria-current="page">Agenda</span>
        <Link href={weekHref}>Week</Link>
        <Link href={monthHref}>Month</Link>
      </nav>
      <div className="dt-agenda__nav">
        <Link href={prevHref} className="admin-btn admin-btn--secondary admin-btn--sm" aria-label="Previous 14 days">
          ‹ Earlier
        </Link>
        <Link href={nextHref} className="admin-btn admin-btn--secondary admin-btn--sm" aria-label="Next 14 days">
          Later ›
        </Link>
      </div>
      {empty ? <p className="dt-muted">No bookings in these 14 days.</p> : null}
      {days
        .filter((d) => d.bookings.length > 0)
        .map((d) => (
          <section key={d.date} className="dt-card">
            <h2 className="dt-card__title">
              {d.date === today ? "Today · " : ""}
              {DAY.format(new Date(`${d.date}T00:00:00Z`))}
            </h2>
            <ul className="dt-list">
              {d.bookings.map((b) => (
                <li key={`${d.date}-${b.id}`}>
                  <Link href={b.project_id ? `/admin/operations/projects/${b.project_id}/` : `/admin/operations/calendar/?view=week&date=${d.date}`} className="dt-list__row">
                    <span className="dt-bar" style={{ background: stageColour(b.project?.stage) }} aria-hidden />
                    <span className="dt-list__text">
                      <span className="dt-list__title">{b.project?.title ?? b.title}</span>
                      <span className="dt-muted">
                        {[b.all_day ? "All day" : `${saTime(b.start_at)}–${saTime(b.end_at)}`, b.teams.join(", ") || "No team", b.project?.site_town, b.status === "tentative" ? "Tentative" : null]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
    </div>
  );
}
