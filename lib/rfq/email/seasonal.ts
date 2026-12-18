/**
 * Seasonal RFQ confirmation (owner, 18 Dec 2026): festive reply while the office is closed,
 * New Year reply through January, then back to the normal reply automatically.
 *
 *  - festive:  from now until 31 Dec 2026 (office closed 18 Dec 2026 to 3 Jan 2027)
 *  - newyear:  1 Jan to 31 Jan 2027; mentions the break only until 3 Jan
 *  - null:     from 1 Feb 2027, so the normal reply is used
 *
 * Dates are read in Africa/Johannesburg. Tables and inline styles only, so Outlook and Gmail
 * render it; same layout as the Xero bridge quote email, in a red festive palette.
 */

export type Season = "festive" | "newyear";

const FESTIVE_START = "2026-12-01";
const NEWYEAR_START = "2027-01-01";
const REOPEN = "2027-01-04";
const SEASON_END = "2027-02-01";

/** Calendar date (YYYY-MM-DD) in South Africa. */
export function saDate(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Johannesburg",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function currentSeason(now: Date = new Date()): Season | null {
  const d = saDate(now);
  if (d >= FESTIVE_START && d < NEWYEAR_START) return "festive";
  if (d >= NEWYEAR_START && d < SEASON_END) return "newyear";
  return null;
}

const C = {
  red: "#B3121B",
  deep: "#7A0C12",
  gold: "#C9A227",
  green: "#1F5E3B",
  ink: "#031926",
  charcoal: "#1F262D",
  stone: "#55606A",
  warm: "#FBF6F1",
};
const F = "Arial,Helvetica,sans-serif";

function esc(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export interface SeasonalInput {
  customerName: string;
  rfqNumber: string;
  serviceRequired?: string;
  projectLocation?: string;
  assetSummaries?: string[];
  replyTo: string;
  /** Contact details from lib/site.ts, passed in so this file has no path-alias imports (unit tests). */
  phone: string;
  whatsAppUrl: string;
  siteUrl: string;
}

export function buildSeasonalConfirmation(
  season: Season,
  input: SeasonalInput,
  now: Date = new Date(),
): { subject: string; html: string; text: string } {
  const closed = season === "festive" || saDate(now) < REOPEN;
  const first = input.customerName.trim().split(/\s+/)[0] || "there";
  const service = input.serviceRequired?.trim() ?? "";
  const site = input.projectLocation?.trim() ?? "";
  const assets = (input.assetSummaries ?? []).filter((s) => s.trim());
  const SITE_URL = input.siteUrl;
  const LOGO = `${SITE_URL}/icons/icon-192.png`;
  const phoneTel = input.phone.replace(/\s/g, "");

  const ribbon = season === "festive" ? "Season's greetings" : "Happy New Year 2027";
  const band =
    season === "festive"
      ? "Closed 18 Dec 2026 – 3 Jan 2027 · Back on Monday 4 January"
      : closed
        ? "Back in the office on Monday 4 January 2027"
        : "Thank you for starting the year with us";
  const subject =
    season === "festive"
      ? `We've received your request ${input.rfqNumber} – season's greetings from Damtech`
      : `We've received your request ${input.rfqNumber} – happy New Year from Damtech`;

  const what = [service && `for <b>${esc(service)}</b>`, site && `at <b>${esc(site)}</b>`]
    .filter(Boolean)
    .join(" ");
  const para1 = `Thank you for asking Damtech to quote. Your request <b>${esc(input.rfqNumber)}</b>${what ? ` ${what}` : ""} is safely logged with us.`;
  const para2 =
    season === "festive"
      ? "Our office and workshop are closed for the festive season from <b>Friday 18 December 2026</b> and open again on <b>Monday 4 January 2027</b>. We'll work through every request in the order it arrived and send your quote in the first week of January."
      : closed
        ? "We're on our New Year break and back in the office on <b>Monday 4 January 2027</b>. Your request is in the queue, and we'll send your quote in the first week of January."
        : "We're back from our New Year break and working through requests in the order they arrived. We'll send your quote as soon as it is ready.";
  const para3 = `If you have photos or measurements of the site, simply reply to this email with them – it helps us quote accurately and quickly${closed && season === "festive" ? " when we're back" : ""}.`;
  const sign =
    season === "festive"
      ? "From all of us at Damtech, thank you for your support this year. We wish you and your family a safe and blessed festive season."
      : "Thank you for choosing Damtech. We wish you a prosperous 2027 and look forward to working with you.";

  const p = (s: string) =>
    `<p style="margin:0 0 14px;font-family:${F};font-size:15px;line-height:1.6;color:${C.charcoal};">${s}</p>`;
  const dots = [C.red, C.gold, C.green, C.red, C.gold, C.green, C.red, C.gold, C.green, C.red, C.gold, C.green, C.red, C.gold, C.green]
    .map(
      (c) =>
        `<td width="10" style="padding:0 5px;"><div style="width:8px;height:8px;border-radius:4px;background:${c};font-size:0;line-height:0;">&nbsp;</div></td>`,
    )
    .join("");
  const summaryRows = [
    `Reference: ${esc(input.rfqNumber)}`,
    service && `Service: ${esc(service)}`,
    site && `Site: ${esc(site)}`,
    ...assets.map((a) => `• ${esc(a)}`),
  ]
    .filter(Boolean)
    .join("<br>");

  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#FFFFFF;">
<div style="display:none;max-height:0;overflow:hidden;">Your request ${esc(input.rfqNumber)} is logged. ${closed ? "We're back on Monday 4 January 2027." : "Your quote follows shortly."}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#FFFFFF;">
<tr><td height="6" bgcolor="${C.red}" style="height:6px;line-height:6px;font-size:0;background:${C.red};">&nbsp;</td></tr>
<tr><td height="2" style="height:2px;line-height:2px;font-size:0;">&nbsp;</td></tr>
<tr><td height="1" bgcolor="${C.gold}" style="height:1px;line-height:1px;font-size:0;background:${C.gold};">&nbsp;</td></tr>
<tr><td align="center" style="padding:0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
 <tr><td style="padding:28px 24px 0;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
   <td valign="middle" style="width:34px;"><img src="${LOGO}" width="24" height="24" alt="" style="display:block;border:0;"></td>
   <td valign="middle" style="font-family:${F};font-size:15px;font-weight:600;color:${C.ink};">Damtech</td></tr></table>
 </td></tr>
 <tr><td style="padding:22px 24px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.red}" style="background:${C.red};border-radius:6px;">
   <tr><td align="center" style="padding:22px 16px 8px;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.2;color:#FFFFFF;">&#10022; ${ribbon} &#10022;</td></tr>
   <tr><td align="center" style="padding:0 16px 18px;font-family:${F};font-size:13px;letter-spacing:1px;color:#F6E7B0;text-transform:uppercase;">${esc(band)}</td></tr>
  </table>
  <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:12px auto 0;"><tr>${dots}</tr></table>
 </td></tr>
 <tr><td style="padding:24px 24px 4px;">
  <h1 style="margin:0 0 18px;font-family:${F};font-size:20px;line-height:1.3;font-weight:600;color:${C.deep};">Thank you, we've received your request</h1>
  ${p(`Hello ${esc(first)},`)}${p(para1)}${p(para2)}${p(para3)}
 </td></tr>
 <tr><td style="padding:4px 24px 0;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.warm}" style="background:${C.warm};border-left:3px solid ${C.gold};">
   <tr><td style="padding:14px 16px;font-family:${F};font-size:14px;line-height:1.6;color:${C.charcoal};"><b style="color:${C.deep};">Your request</b><br>${summaryRows}</td></tr></table>
 </td></tr>
 <tr><td style="padding:22px 24px 0;"><p style="margin:0;font-family:${F};font-size:14px;line-height:1.6;font-style:italic;color:${C.stone};">${sign}</p></td></tr>
 <tr><td style="padding:28px 24px 32px;">
  <p style="margin:0;padding-top:16px;border-top:1px solid ${C.red};font-family:${F};font-size:13px;line-height:1.8;color:${C.stone};">
   Damtech Structural Solutions<br>
   <a href="tel:${phoneTel}" style="color:${C.stone};text-decoration:none;">${esc(input.phone)}</a> &middot; <a href="mailto:${esc(input.replyTo)}" style="color:${C.stone};text-decoration:none;">${esc(input.replyTo)}</a> &middot; <a href="${esc(input.whatsAppUrl)}" style="color:${C.stone};text-decoration:none;">WhatsApp</a> &middot; <a href="${SITE_URL}" style="color:${C.stone};text-decoration:none;">dam-tech.co.za</a>
  </p>
 </td></tr>
</table></td></tr></table></body></html>`;

  const strip = (s: string) => s.replace(/<[^>]+>/g, "");
  const text = [
    `Hello ${first},`,
    "",
    strip(para1),
    "",
    strip(para2),
    "",
    strip(para3),
    "",
    `Your request: ${input.rfqNumber}${service ? ` · ${service}` : ""}${site ? ` · ${site}` : ""}`,
    ...assets.map((a) => `• ${a}`),
    "",
    sign,
    "",
    `Damtech Structural Solutions · ${input.phone} · ${input.replyTo} · ${SITE_URL}`,
  ].join("\n");

  return { subject, html, text };
}
