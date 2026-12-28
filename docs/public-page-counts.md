# Public page counts

Owners can open Website traffic from the sales dashboard. The separate report shows daily totals and the top 15 public paths over 28 South African calendar days, including today. It has no polling or dashboard query. Earlier totals remain in the aggregate table. No historical backfill is possible.

Each visible public sitemap page sends a same-origin POST on production. Reloads and returning to a page after navigation count again. Changing a query string, opening cookie settings, tab visibility changes on a counted page and link prefetches do not. This runs separately from Google and Meta consent. No client identifier, cookies, referrer, search string or event body is sent by the counter. Normal network infrastructure still processes connection data. Only day, public path and cumulative views are stored in the table.

Only the server service role can increment or query aggregates. The owner gate must precede the report query. The count is approximate. Script blockers, incompatible browsers, failed requests and missing JavaScript can undercount. Automated requests can inflate counts despite request checks and common bot filtering. Never use this as a count of unique people, attribution or billing.

## Release checks

- Apply the daily public views migration before releasing the app. Check ordinary database roles cannot access the table or either function.
- Verify a visible public page sends one empty POST with only a sitemap path in X-Public-Page. Check for HTTP 204 and verify the daily total. Private and transaction pages must not send it.
- Confirm an unauthenticated visitor cannot see /admin/traffic/ and non-owners are redirected.
- If collection must stop, revert the application change first. Keep the protected totals until the owner decides on retention.
