import Link from "next/link";
import type { Metadata } from "next";
import { adminOpsDb } from "@/lib/operations/admin-db";
import { todayInSouthAfrica } from "@/lib/operations/lifecycle";
import { addDays, saTime } from "@/lib/operations/calendar";
import { groupForStage } from "@/lib/operations/board";
import type { ProjectStage } from "@/lib/operations/types";
import { stageColour } from "@/lib/mobile/scope";
import { bookingsOn, nextActionsDue, stageCounts } from "@/lib/mobile/phone";
import { loadPhoneBookings, loadPhoneProjects, loadPhoneScope, type PhoneBooking } from "@/lib/mobile/today-store";
import { loadFeedFor } from "@/lib/mobile/feed-store";
import { latestApk } from "@/lib/mobile/apk-store";
import { createServiceRoleClient } from "@/lib/supabase/admin";
import { formatOpsDate } from "@/components/admin/operations/ops-format";
import { AdminPageHeader } from "@/components/admin/ui";
import { PullToRefresh } from "@/components/admin/mobile/PullToRefresh";
import { AppUpdateBanner } from "@/components/admin/mobile/AppUpdateBanner";
import { FeedList } from "@/components/admin/mobile/FeedList";

export const metadata: Metadata = { title: "Today" };
export const dynamic = "force-dynamic";

const STAGE_SHORT: Record<string, string> = {
  awaiting_deposit: "Deposit",
  planning: "Planning",
  scheduled: "Scheduled",
  in_progress: "On site",
  handover: "Handover",
  completed: "Done",
};

function BookingList({ bookings, empty }: { bookings: PhoneBooking[]; empty: string }) {
  if (!bookings.length) return <p className="dt-muted">{empty}</p>;
  return (
    <ul className="dt-list">
      {bookings.map((b) => (
        <li key={b.id}>
          <Link href={b.project_id ? `/admin/operations/projects/${b.project_id}/` : "/admin/operations/calendar/"} className="dt-list__row">
            <span className="dt-bar" style={{ background: stageColour(b.project?.stage) }} aria-hidden />
            <span className="dt-list__text">
              <span className="dt-list__title">{b.project?.title ?? b.title}</span>
              <span className="dt-muted">
                {[b.all_day ? "All day" : `${saTime(b.start_at)}–${saTime(b.end_at)}`, b.teams.join(", ") || "No team", b.project?.site_town].filter(Boolean).join(" · ")}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Phone home screen (DamTech Ops app v2): stage counts, next actions, today and tomorrow's bookings, latest updates. */
export default async function TodayPage({ searchParams }: { searchParams: Promise<{ assigned?: string }> }) {
  const assigned = (await searchParams).assigned === "1";
  const { db, admin } = await adminOpsDb();
  const today = todayInSouthAfrica();
  const tomorrow = addDays(today, 1);
  const scope = await loadPhoneScope(db, admin);
  const [projects, feed, latest] = await Promise.all([
    loadPhoneProjects(db, scope),
    loadFeedFor(db, admin, 5),
    latestApk(createServiceRoleClient()).catch(() => null),
  ]);
  const bookings = await loadPhoneBookings(db, scope, projects, today, 2);
  const counts = stageCounts(projects).filter((c) => c.stage !== "completed" || c.count > 0);
  const due = assigned
    ? nextActionsDue(projects.filter(p => p.project_lead_id === admin.profile.id && !p.on_hold), today, 0)
    : nextActionsDue(projects, today).slice(0, 8);

  return (
    <PullToRefresh>
      <div className="admin-stack--page dt-phone">
        <AdminPageHeader title="Today" description={formatOpsDate(today)} />
        <AppUpdateBanner latest={latest ? { version: latest.version, version_code: latest.version_code } : null} />

        <nav className="dt-stagechips" aria-label="Projects by stage">
          {counts.map((c) => (
            <Link
              key={c.stage}
              href={`/admin/operations/projects/?stage=${groupForStage(c.stage as ProjectStage)}`}
              className="dt-stagechip"
              style={{ borderColor: stageColour(c.stage) }}
            >
              <span className="dt-stagechip__n" style={{ color: stageColour(c.stage) }}>
                {c.count}
              </span>
              <span>{STAGE_SHORT[c.stage]}</span>
            </Link>
          ))}
        </nav>

        <section className="dt-card" aria-labelledby="dt-due">
          <h2 id="dt-due" className="dt-card__title">{assigned ? "My actions due" : "Next actions due"}</h2>
          {assigned && <Link className="dt-link" href="/admin/today/#dt-due">View all upcoming actions</Link>}
          {due.length ? (
            <ul className="dt-list">
              {due.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/operations/projects/${p.id}/`} className="dt-list__row">
                    <span className="dt-bar" style={{ background: stageColour(p.stage) }} aria-hidden />
                    <span className="dt-list__text">
                      <span className="dt-list__title">{p.title}</span>
                      <span>{p.next_action}</span>
                      <span className={p.overdue ? "dt-bad" : "dt-muted"}>
                        {p.overdue ? "Overdue, was due " : "Due "}
                        {formatOpsDate(p.next_action_due)}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="dt-muted">{assigned ? "No actions due on your projects." : "Nothing due in the next 7 days."}</p>
          )}
        </section>

        <section className="dt-card" aria-labelledby="dt-today">
          <h2 id="dt-today" className="dt-card__title">On site today</h2>
          <BookingList bookings={bookingsOn(bookings, today)} empty="No bookings today." />
          <h2 className="dt-card__title dt-card__title--sub">Tomorrow</h2>
          <BookingList bookings={bookingsOn(bookings, tomorrow)} empty="No bookings tomorrow." />
        </section>

        <section className="dt-card" aria-labelledby="dt-updates">
          <h2 id="dt-updates" className="dt-card__title">Latest updates</h2>
          <FeedList items={feed} />
          <Link href="/admin/alerts/" className="dt-link">All updates</Link>
        </section>
      </div>
    </PullToRefresh>
  );
}
