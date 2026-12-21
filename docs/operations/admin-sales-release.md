# Sales-first admin release

## What the team sees

Start in Sales overview. Click a pipeline stage to open matching enquiries. Won counts non-archived enquiries whose recorded Xero quote status is ACCEPTED or INVOICED. These enquiries leave the other dashboard stages. A local draft conversion alone never counts as won. Open the statistics link for time ranges, demand by service and province, and recent activity.

New commercial quotes and invoices belong in Xero. Link the Xero reference from the enquiry. Historical website quotes and internal reservoir tools are in the owner archive. Previously issued customer links retain view and download access subject to validity. The public quote request and customer calculators remain available.

The existing scheduled project import creates new accepted work for review. Check the customer, service, site and scope explicitly before scheduling. Resolve ambiguous links in the Xero review queue. Site inspections can precede confirmation. Assign a staff account in the project details to direct work notifications. Free-text site names do not grant access. Payment changes stay off push alerts.

Authorised users see cumulative payments on linked approved and paid project invoices. Outstanding and overdue figures use the wider receivables report. Overdue is included in outstanding. Project and report refresh timestamps are separate. The import cadence has not changed. The summary is not a bank reconciliation.

## Performance and safety

The enquiry menu, bell, dashboard and inbox share a request-local, permission-filtered status read. The overview defers historical details and limits financial queries to the authorised dashboard. The project quote picker loads on demand and shares fresh results for up to 60 seconds per server instance. Manual payment refresh checks the returned documents before writing and guards project totals against incomplete reads. Individual invoice links may need another refresh after an interrupted write.

## Release verification

Run the offline test suite, lint, type checking, production build and sitemap check. Verify the owner archive and assigned project alert migrations in isolation. Pair both migrations with the application release. No historical replay, automatic invoice matching or update to Xero is needed. Check active roles and access to the archive, project review, calendar, phone preferences and financial summary using approved test accounts. Compare individual Xero records and actual handset delivery separately.

See [owner archive](owner-quote-archive.md) for access rollback. For notifications, restore the prior mobile functions and activity trigger from the December mobile migrations, remove the assignment trigger and restore previous defaults under controlled maintenance. Keep the activity history. Do not re-enable legacy quote issuance or reminders without a separate decision.
