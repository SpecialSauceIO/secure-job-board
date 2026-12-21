-- Employer ATS Build Wave 3: Auto-Tagged Channel Attribution & Custom Reporting Studio
-- Reference schema contract (100% live-DB compatible via existing JSONB / description envelopes):
--   1. organizations.description stores [REPORT_STUDIO_CFG:<base64url>] for per-org default card visibility & pinned custom cards.
--   2. jobs.structured_requirements (_ss_job_meta: true) stores channel_events[] (bounded to 150 newest events per job) for front-door intake & pre-ID gate block attribution.
--   3. applications.match_data._ss_meta stores channel_source and intake_mode for downstream pipeline, scorecard, offer, and hire attribution.
-- No destructive or unmigrated column alterations required.
SELECT 1;
