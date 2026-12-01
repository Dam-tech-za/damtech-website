import Link from "next/link";
import type { Metadata } from "next";
import { unstable_rethrow } from "next/navigation";
import { canPerform } from "@/lib/auth/permissions";
import { adminOpsDb } from "@/lib/operations/admin-db";
import { addDays, dayList, isIsoDate, monthGridStart, saDate, weekStart } from "@/lib/operations/calendar";
import { loadCalendar } from "@/lib/operations/calendar-store";
import { AdminErrorState, AdminInfoBanner, AdminPageHeader } from "@/components/admin/ui";
import { CalendarWorkspace } from "@/components/admin/operations/calendar/CalendarWorkspace";
import { agendaDays } from "@/lib/mobile/phone";
import { loadPhoneBookings, loadPhoneProjects, loadPhoneScope } from "@/lib/mobile/today-store";
import { AgendaView } from "@/components/admin/mobile/AgendaView";
import { PullToRefresh } from "@/components/admin/mobile/PullToRefresh";

export const metadata: Metadata = { title: "Calendar" };

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

const MONTH = new Intl.DateTimeFormat("en-ZA", { month: "long", year: "numeric", timeZone: "UTC" });
const SHORT = new Intl.DateTimeFormat("en-ZA", { day: "numeric", month: "short", timeZone: "UTC" });
const d = (iso: string) => new Date(`${iso}T00:00:00Z`);

function href(view: string, date: string) {
  return `/admin/operations/calendar/?view=${view}&date=${date}`;
}

const header = <AdminPageHeader title="Calendar" description="Which team is where, and which jobs still need a date." />;

export default async function CalendarPage(props: { searchParams: Promise<Search> }) {
  try {
    return await CalendarPageInner(props);
  } catch (error) {
    unstable_rethrow(error);
    console.error("[calendar] page:", error instanceof Error ? error.message : error);
    return (
      <div className="admin-stack--page ops">
        {header}
        <AdminErrorState title="The calendar could not be loaded." message="Refresh in a moment." />
      </div>
    );
  }
}

async function CalendarPageInner({ searchParams }: { searchParams: Promise<Search> }) {
  {
    const sp = await searchParams;
    const asked = one(sp.view);
    const view = asked === "week" ? "week" : "month";
    const today = saDate(new Date());
    const anchor = isIsoDate(one(sp.date)) ? one(sp.date) : today;

    // Phones: agenda (next 14 days) by default, with Week / Month toggles.
    // No ?view: agenda on phones, the month grid on bigger screens (CSS picks).
    const showAgenda = asked === "agenda" || !asked;
    const agendaPromise = showAgenda
      ? adminOpsDb().then(async ({ db, admin }) => {
          const scope = await loadPhoneScope(db, admin);
          const projects = await loadPhoneProjects(db, scope);
          return agendaDays(await loadPhoneBookings(db, scope, projects, anchor, 14), anchor, 14);
        })
      : null;
    const agendaDaysList = asked === "agenda" ? await agendaPromise : null;
    const agendaView = (list: Awaited<NonNullable<typeof agendaPromise>>) => (
      <AgendaView
        days={list}
        today={today}
        weekHref={href("week", anchor)}
        monthHref={href("month", anchor)}
        prevHref={href("agenda", addDays(anchor, -14))}
        nextHref={href("agenda", addDays(anchor, 14))}
      />
    );
    if (asked === "agenda" && agendaDaysList) {
      return (
        <PullToRefresh>
          <div className="admin-stack--page ops ops-calendar-page">
            {header}
            {agendaView(agendaDaysList)}
          </div>
        </PullToRefresh>
      );
    }

    const start = view === "week" ? weekStart(anchor) : monthGridStart(anchor);
    const count = view === "week" ? 7 : 42;
    const days = dayList(start, count);
    const end = addDays(start, count);

    const { db, admin } = await adminOpsDb();
    const [load, phoneAgenda] = await Promise.all([loadCalendar(db, start, end), agendaPromise]);
    const agendaEl = phoneAgenda ? agendaView(phoneAgenda) : null;

    if (load.state === "not_installed") {
      return (
        <div className="admin-stack--page ops">
          {header}
          <AdminInfoBanner tone="info">
            <strong>The calendar is not switched on yet.</strong>{" "}
            Its database tables have not been added. Nothing else is affected.
          </AdminInfoBanner>
        </div>
      );
    }
    if (load.state === "error") {
      return (
        <div className="admin-stack--page ops">
          {header}
          <AdminErrorState title="The calendar could not be loaded." message="Refresh in a moment." />
        </div>
      );
    }

    const monthAnchor = `${anchor.slice(0, 7)}-15`;
    const rangeLabel =
      view === "week" ? `${SHORT.format(d(start))} – ${SHORT.format(d(addDays(start, 6)))} ${start.slice(0, 4)}` : MONTH.format(d(monthAnchor));
    const step = (n: number) => (view === "week" ? addDays(anchor, 7 * n) : addDays(`${anchor.slice(0, 7)}-01`, n > 0 ? 32 : -1).slice(0, 7) + "-01");

    return (
      <div className="admin-stack--page ops ops-calendar-page">
        {header}
        {agendaEl ? <div className="dt-phone-only">{agendaEl}</div> : (
          <nav className="dt-viewtoggle dt-phone-only" aria-label="Calendar view">
            <Link href={href("agenda", anchor)}>Agenda</Link>
            <Link href={href("week", anchor)} aria-current={view === "week" ? "page" : undefined}>Week</Link>
            <Link href={href("month", anchor)} aria-current={view === "month" ? "page" : undefined}>Month</Link>
          </nav>
        )}
        <div className={agendaEl ? "dt-desktop-only" : undefined}>
        <CalendarWorkspace
          view={view}
          anchor={view === "week" ? anchor : monthAnchor}
          today={today}
          days={days}
          teams={load.teams}
          bookings={load.bookings}
          backlog={load.backlog}
          projects={load.projects}
          outlookCalendars={load.outlookCalendars}
          canEdit={canPerform(admin.profile.role, "manageOperations")}
          prevHref={href(view, step(-1))}
          nextHref={href(view, step(1))}
          todayHref={href(view, today)}
          weekHref={href("week", anchor)}
          monthHref={href("month", anchor)}
          rangeLabel={rangeLabel}
        />
        </div>
      </div>
    );
  }
}
