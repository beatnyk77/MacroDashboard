-- =====================================================
-- India GST gross collections (monthly, INR crore)
-- =====================================================
-- The API docs have promised "india_gst_collections" since launch with no series
-- behind it. GSTN publishes gross and net GST revenue for each month on the first
-- of the following month, and the GST Council press release carries the same
-- headline figure. That is public data with no redistribution restriction, unlike
-- the PMI (S&P Global, licensed) and unlike credit-to-GDP (BIS, permitted with
-- attribution and no separate charge to subscribers).
--
-- Provenance of each row: GSTN's monthly release, dated the first of the following
-- month. November 2026 is from the GST Council release of 1 December 2026
-- (gross GST 2,16,548 crore, +27.2% y/y). The earlier months are the figures from
-- GSTN's monthly releases as compiled in one place, cross-checked against that
-- November release; they are provisional, as every GSTN report is, and can be
-- revised slightly in a later report. A direct GSTN ingest should replace them.

begin;

INSERT INTO data_sources (name, api_endpoint, auth_type) VALUES ('GSTN', 'https://www.gst.gov.in/newsandupdates', 'none')
ON CONFLICT (name) DO NOTHING;

INSERT INTO metrics (id, name, description, source_id, native_frequency, display_frequency, unit, unit_label, tier, category, expected_interval_days, methodology_note, is_active)
VALUES (
  'IN_GST_COLLECTIONS_INR_CR',
  'India GST gross collections',
  'Gross Goods and Services Tax revenue collected in the month, before refunds, in INR crore. Published by GSTN on the first of the following month; provisional and subject to revision.',
  (SELECT id FROM data_sources WHERE name = 'GSTN'),
  'monthly', 'monthly', 'INR crore', 'INR crore', 'core', 'fiscal', 35,
  'Gross GST revenue for the month (domestic plus imports, before refunds), from the GSTN monthly GST revenue release dated the first of the following month. Month is recorded as the first day of the reporting month. Figures are provisional; GSTN can revise them in a later report.',
  true
)
ON CONFLICT (id) DO UPDATE SET
  description = EXCLUDED.description,
  methodology_note = EXCLUDED.methodology_note,
  is_active = true;

INSERT INTO metric_observations (metric_id, as_of_date, value, provenance, source_ref, last_updated_at)
VALUES
  ('IN_GST_COLLECTIONS_INR_CR', '2025-11-01', 170276, 'verified_historical', 'GSTN monthly GST revenue release, 1 Dec 2025', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2025-12-01', 174550, 'verified_historical', 'GSTN monthly GST revenue release, 1 Jan 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-01-01', 193384, 'verified_historical', 'GSTN monthly GST revenue release, 1 Feb 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-02-01', 183609, 'verified_historical', 'GSTN monthly GST revenue release, 1 Mar 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-03-01', 200064, 'verified_historical', 'GSTN monthly GST revenue release, 1 Apr 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-04-01', 242702, 'verified_historical', 'GSTN monthly GST revenue release, 1 May 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-05-01', 194184, 'verified_historical', 'GSTN monthly GST revenue release, 2 Jun 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-06-01', 194812, 'verified_historical', 'GSTN monthly GST revenue release, 1 Jul 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-07-01', 211205, 'verified_historical', 'GSTN monthly GST revenue release, 1 Aug 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-08-01', 199853, 'verified_historical', 'GSTN monthly GST revenue release, 1 Sep 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-09-01', 203521, 'verified_historical', 'GSTN monthly GST revenue release, 1 Oct 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-10-01', 231290, 'verified_historical', 'GSTN monthly GST revenue release, 1 Nov 2026', NOW()),
  ('IN_GST_COLLECTIONS_INR_CR', '2026-11-01', 216548, 'verified_historical', 'GST Council release, 1 Dec 2026 (gross GST 2,16,548 crore, +27.2% y/y)', NOW())
ON CONFLICT (metric_id, as_of_date) DO UPDATE SET
  value = EXCLUDED.value,
  source_ref = EXCLUDED.source_ref,
  provenance = EXCLUDED.provenance,
  last_updated_at = NOW();

commit;
