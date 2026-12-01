/**
 * Phone-first screens (DamTech Ops app v2): Today, Projects cards, Calendar
 * agenda. Pure helpers so they run under the node test runner.
 */

import { addDays, saDate } from "../operations/calendar.ts";

/** Stages in board order (same as the widgets). */
export const PHONE_STAGES = ["awaiting_deposit", "planning", "scheduled", "in_progress", "handover", "completed"] as const;

export type PhoneProject = {
  id: string;
  title: string;
  stage: string;
  next_action: string | null;
  next_action_due: string | null;
  archived_at?: string | null;
};

/** Count of open projects per stage (archived left out), in board order. */
export function stageCounts(projects: Pick<PhoneProject, "stage" | "archived_at">[]): { stage: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of projects) {
    if (p.archived_at) continue;
    counts.set(p.stage, (counts.get(p.stage) ?? 0) + 1);
  }
  return PHONE_STAGES.map((stage) => ({ stage, count: counts.get(stage) ?? 0 }));
}

/**
 * "Next actions due": open projects with a next action and a due date up to
 * `withinDays` ahead, overdue first (oldest first), then soonest.
 */
export function nextActionsDue<T extends PhoneProject>(projects: T[], today: string, withinDays = 7): (T & { overdue: boolean })[] {
  const until = addDays(today, withinDays);
  return projects
    .filter((p) => !p.archived_at && p.stage !== "completed" && p.next_action && p.next_action_due && p.next_action_due <= until)
    .map((p) => ({ ...p, overdue: (p.next_action_due as string) < today }))
    .sort((a, b) => (a.next_action_due as string).localeCompare(b.next_action_due as string));
}

export type AgendaBooking = { id: string; start_at: string; end_at: string; status: string };

/**
 * Bookings per South African day for `days` days from `from`. A booking that
 * spans several days is listed on each day it covers. Cancelled ones are left out.
 */
export function agendaDays<T extends AgendaBooking>(bookings: T[], from: string, days = 14): { date: string; bookings: T[] }[] {
  const out: { date: string; bookings: T[] }[] = [];
  const live = bookings.filter((b) => b.status !== "cancelled").sort((a, b) => a.start_at.localeCompare(b.start_at));
  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    // end_at is exclusive: a booking ending at midnight does not cover the next day.
    const onDay = live.filter((b) => saDate(b.start_at) <= date && saDate(new Date(new Date(b.end_at).getTime() - 1)) >= date);
    out.push({ date, bookings: onDay });
  }
  return out;
}

/** Bookings on one day (Today screen: today and tomorrow). */
export function bookingsOn<T extends AgendaBooking>(bookings: T[], date: string): T[] {
  return agendaDays(bookings, date, 1)[0].bookings;
}

/** Phone number to tel: and WhatsApp links (South African numbers to +27). */
export function contactLinks(phone: string | null | undefined): { tel: string; whatsapp: string } | null {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  if (!digits) return null;
  let intl = digits.startsWith("+") ? digits.slice(1) : digits;
  if (intl.startsWith("00")) intl = intl.slice(2);
  else if (intl.startsWith("0")) intl = `27${intl.slice(1)}`;
  if (!/^\d{9,15}$/.test(intl)) return null;
  return { tel: `tel:+${intl}`, whatsapp: `https://wa.me/${intl}` };
}
