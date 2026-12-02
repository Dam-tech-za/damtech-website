# Automated operations: Phase 1 progress

- 1 Dec 2026: engines ported with parity (PR "Ops pricing engine"). Foundation tables applied to Supabase (`supabase/migrations/20261201150000_ops_automation_foundation.sql`, server-only, RLS on). Loaded directly from the private operations repository (not committed here): the 7 active parameter versions (pvc r7, torch-on r8, hdpe draft8, ring beam r1, reservoir r15, Aluzinc and HDPE-liner overlays; each verified by checksum against its file), the 1.0 mm HDPE stock ledger (8,820 m² left), 11 owner rules, 6 authority rules. `auto_send_enabled` = false.
