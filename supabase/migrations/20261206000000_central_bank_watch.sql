-- Central Bank Watch (phase 1 data plumbing): meeting calendar, calendar-check log, metric registry, crons.
-- Sources are free and licence-clean. World Gold Council data is NOT used (redistribution prohibited).
-- No market-implied probabilities in v1.

CREATE TABLE IF NOT EXISTS public.cb_meetings (
  id            BIGSERIAL PRIMARY KEY,
  bank_code     TEXT NOT NULL CHECK (bank_code IN ('FED','ECB','BOJ','BOE','RBI','PBOC')),
  event_kind    TEXT NOT NULL CHECK (event_kind IN ('policy_decision','lpr_fixing')),
  meeting_start DATE,
  decision_date DATE NOT NULL,
  has_projections BOOLEAN,
  date_basis    TEXT NOT NULL CHECK (date_basis IN ('published','rule_based')),
  status        TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','removed_at_source')),
  source_name   TEXT NOT NULL,
  source_url    TEXT NOT NULL,
  verified_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (bank_code, event_kind, decision_date)
);
COMMENT ON TABLE public.cb_meetings IS 'Central bank decision calendar. decision_date is the announcement day. date_basis=rule_based rows (PBoC LPR) are computed, not published.';
COMMENT ON COLUMN public.cb_meetings.has_projections IS 'True when the bank publishes projections at this meeting (Fed SEP, BoE MPR); NULL when the source page does not say.';

CREATE TABLE IF NOT EXISTS public.cb_calendar_checks (
  id BIGSERIAL PRIMARY KEY,
  bank_code TEXT NOT NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ok BOOLEAN NOT NULL,
  parsed_count INTEGER,
  added DATE[],
  removed_at_source DATE[],
  error TEXT,
  source_url TEXT
);
COMMENT ON TABLE public.cb_calendar_checks IS 'Log of each weekly calendar re-verification against the bank''s own page.';

ALTER TABLE public.cb_meetings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cb_calendar_checks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public read cb_meetings" ON public.cb_meetings;
CREATE POLICY "Public read cb_meetings" ON public.cb_meetings FOR SELECT USING (true);
DROP POLICY IF EXISTS "Public read cb_calendar_checks" ON public.cb_calendar_checks;
CREATE POLICY "Public read cb_calendar_checks" ON public.cb_calendar_checks FOR SELECT USING (true);
DROP POLICY IF EXISTS "Service role cb_meetings" ON public.cb_meetings;
CREATE POLICY "Service role cb_meetings" ON public.cb_meetings FOR ALL USING (auth.role() = 'service_role');
DROP POLICY IF EXISTS "Service role cb_calendar_checks" ON public.cb_calendar_checks;
CREATE POLICY "Service role cb_calendar_checks" ON public.cb_calendar_checks FOR ALL USING (auth.role() = 'service_role');

-- Seed: dates parsed from each bank's own published calendar on 2026-12-06 (the weekly job re-verifies them).
INSERT INTO public.cb_meetings (bank_code, event_kind, meeting_start, decision_date, has_projections, date_basis, source_name, source_url, verified_at) 
SELECT v.bank_code, v.event_kind, v.meeting_start::date, v.decision_date::date, v.has_projections, v.date_basis, v.source_name, v.source_url, '2026-12-06T10:00:00Z'::timestamptz FROM (VALUES
  ('FED', 'policy_decision', '2026-01-27', '2026-01-28', false, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2026-03-17', '2026-03-18', true, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2026-04-28', '2026-04-29', false, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2026-06-16', '2026-06-17', true, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2026-07-28', '2026-07-29', false, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2026-09-15', '2026-09-16', true, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2026-10-27', '2026-10-28', false, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2026-12-08', '2026-12-09', true, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2027-01-26', '2027-01-27', NULL, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2027-03-16', '2027-03-17', NULL, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2027-04-27', '2027-04-28', NULL, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2027-06-08', '2027-06-09', NULL, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2027-07-27', '2027-07-28', NULL, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2027-09-14', '2027-09-15', NULL, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2027-10-26', '2027-10-27', NULL, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('FED', 'policy_decision', '2027-11-16', '2027-11-17', NULL, 'published', 'Federal Reserve, FOMC calendars', 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm'),
  ('ECB', 'policy_decision', '2026-12-16', '2026-12-17', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2027-02-03', '2027-02-04', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2027-03-17', '2027-03-18', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2027-04-28', '2027-04-29', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2027-06-09', '2027-06-10', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2027-07-21', '2027-07-22', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2027-09-08', '2027-09-09', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2027-10-27', '2027-10-28', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2027-12-15', '2027-12-16', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2028-02-02', '2028-02-03', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2028-03-22', '2028-03-23', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2028-05-03', '2028-05-04', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2028-06-07', '2028-06-08', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2028-07-19', '2028-07-20', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2028-09-06', '2028-09-07', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', NULL, '2028-10-12', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('ECB', 'policy_decision', '2028-12-06', '2028-12-07', NULL, 'published', 'ECB, Governing Council meeting calendar', 'https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html'),
  ('BOJ', 'policy_decision', '2026-01-22', '2026-01-23', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2026-03-18', '2026-03-19', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2026-04-27', '2026-04-28', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2026-06-15', '2026-06-16', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2026-07-30', '2026-07-31', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2026-09-17', '2026-09-18', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2026-10-29', '2026-10-30', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2026-12-17', '2026-12-18', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2027-01-21', '2027-01-22', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2027-03-17', '2027-03-18', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2027-04-27', '2027-04-28', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2027-06-10', '2027-06-11', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2027-07-21', '2027-07-22', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2027-09-21', '2027-09-22', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2027-10-28', '2027-10-29', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOJ', 'policy_decision', '2027-12-16', '2027-12-17', NULL, 'published', 'Bank of Japan, Monetary Policy Meetings schedule', 'https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm'),
  ('BOE', 'policy_decision', NULL, '2026-02-05', true, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2026-03-19', false, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2026-04-30', true, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2026-06-18', false, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2026-07-30', true, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2026-09-17', false, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2026-11-05', true, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2026-12-17', false, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2027-02-04', true, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2027-03-18', false, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2027-04-29', true, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2027-06-17', false, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2027-07-29', true, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2027-09-16', false, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2027-11-04', true, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('BOE', 'policy_decision', NULL, '2027-12-16', false, 'published', 'Bank of England, upcoming MPC dates', 'https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates'),
  ('RBI', 'policy_decision', '2026-04-06', '2026-04-08', NULL, 'published', 'RBI, MPC meeting schedule 2026-27 (press release 2026-03-23)', 'https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=62422'),
  ('RBI', 'policy_decision', '2026-06-03', '2026-06-05', NULL, 'published', 'RBI, MPC meeting schedule 2026-27 (press release 2026-03-23)', 'https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=62422'),
  ('RBI', 'policy_decision', '2026-08-03', '2026-08-05', NULL, 'published', 'RBI, MPC meeting schedule 2026-27 (press release 2026-03-23)', 'https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=62422'),
  ('RBI', 'policy_decision', '2026-10-05', '2026-10-07', NULL, 'published', 'RBI, MPC meeting schedule 2026-27 (press release 2026-03-23)', 'https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=62422'),
  ('RBI', 'policy_decision', '2026-12-02', '2026-12-04', NULL, 'published', 'RBI, MPC meeting schedule 2026-27 (press release 2026-03-23)', 'https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=62422'),
  ('RBI', 'policy_decision', '2027-02-03', '2027-02-05', NULL, 'published', 'RBI, MPC meeting schedule 2026-27 (press release 2026-03-23)', 'https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=62422')
) AS v(bank_code, event_kind, meeting_start, decision_date, has_projections, date_basis, source_name, source_url)
ON CONFLICT (bank_code, event_kind, decision_date) DO NOTHING;

-- PBoC has no meeting calendar. Its monthly event is the LPR fixing on the 20th (next weekday if weekend). Public holidays are not modelled.
INSERT INTO public.cb_meetings (bank_code, event_kind, decision_date, has_projections, date_basis, source_name, source_url, verified_at)
SELECT 'PBOC', 'lpr_fixing',
  CASE EXTRACT(DOW FROM d::date) WHEN 6 THEN d::date + 2 WHEN 0 THEN d::date + 1 ELSE d::date END,
  false, 'rule_based', 'Rule: 20th of each month, next weekday if weekend (holidays not modelled)',
  'https://www.pbc.gov.cn/en/3688006/index.html', '2026-12-06T10:00:00Z'
FROM generate_series('2026-12-20'::date, '2028-02-20'::date, interval '1 month') AS d
ON CONFLICT (bank_code, event_kind, decision_date) DO NOTHING;

-- Data sources

INSERT INTO data_sources (name, api_endpoint, auth_type, metadata) VALUES
  ('Bank of England', 'https://www.bankofengland.co.uk/boeapps/database', 'none', '{}'::jsonb),
  ('Bank of Japan', 'https://www.stat-search.boj.or.jp/api/v1', 'none', '{}'::jsonb),
  ('ECB', 'https://data-api.ecb.europa.eu/service', 'none', '{}'::jsonb),
  ('chinadata.live', 'https://chinadata.live/api/v2', 'none', '{}'::jsonb),
  ('IMF IRFCL', 'https://api.imf.org/external/sdmx/2.1', 'none', '{}'::jsonb)
ON CONFLICT (name) DO NOTHING;

-- Metric registry (observations fail the metrics foreign key if a metric is not registered)
INSERT INTO metrics (id, name, description, source_id, native_frequency, display_frequency, unit, unit_label, tier, category, expected_interval_days, methodology_note) VALUES
  ('CBW_FED_TARGET_UPPER', 'Fed funds target range, upper bound', 'FOMC target range upper limit (FRED: DFEDTARU)', (SELECT id FROM data_sources WHERE name = 'FRED'), 'daily', 'daily', '%', 'percent', 'secondary', 'macro_regime', 5, 'Federal Reserve target range, daily series republished by FRED.'),
  ('CBW_FED_TARGET_LOWER', 'Fed funds target range, lower bound', 'FOMC target range lower limit (FRED: DFEDTARL)', (SELECT id FROM data_sources WHERE name = 'FRED'), 'daily', 'daily', '%', 'percent', 'secondary', 'macro_regime', 5, 'Federal Reserve target range, daily series republished by FRED.'),
  ('CBW_ECB_DFR', 'ECB deposit facility rate', 'ECB deposit facility rate, the policy rate (FRED: ECBDFR)', (SELECT id FROM data_sources WHERE name = 'FRED'), 'daily', 'daily', '%', 'percent', 'secondary', 'macro_regime', 5, 'ECB key rate, republished by FRED.'),
  ('CBW_ECB_MRO', 'ECB main refinancing operations rate', 'ECB MRO rate (FRED: ECBMRRFR)', (SELECT id FROM data_sources WHERE name = 'FRED'), 'daily', 'daily', '%', 'percent', 'secondary', 'macro_regime', 5, 'ECB key rate, republished by FRED.'),
  ('CBW_BOE_BANK_RATE', 'Bank of England Bank Rate', 'Official Bank Rate, daily (BoE IADB: IUDBEDR)', (SELECT id FROM data_sources WHERE name = 'Bank of England'), 'daily', 'daily', '%', 'percent', 'secondary', 'macro_regime', 5, 'Bank of England Interactive Database, Open Government Licence v3.0.'),
  ('CBW_BOJ_CALL_RATE', 'BoJ uncollateralized overnight call rate', 'Daily average of the uncollateralized overnight call rate, the BoJ operating target (BoJ: FM01 STRDCLUCON). The announced target is a level for this rate; the stored value is the realised average.', (SELECT id FROM data_sources WHERE name = 'Bank of Japan'), 'daily', 'daily', '%', 'percent', 'secondary', 'macro_regime', 7, 'Realised average, not the announced target.'),
  ('CBW_PBOC_RR7D', 'PBoC 7-day reverse repo rate', 'Rate of the latest PBC 7-day open market operation at each month end (chinadata.live: china-reverse-repo-rate-7d)', (SELECT id FROM data_sources WHERE name = 'chinadata.live'), 'monthly', 'monthly', '%', 'percent', 'secondary', 'macro_regime', 40, 'Republished by chinadata.live from PBC announcements; not the PBC site itself.'),
  ('CBW_PBOC_LPR_1Y', 'China 1-year Loan Prime Rate', '1-year LPR, fixed monthly (chinadata.live: china-lpr-1y)', (SELECT id FROM data_sources WHERE name = 'chinadata.live'), 'monthly', 'monthly', '%', 'percent', 'secondary', 'macro_regime', 40, 'Republished by chinadata.live from NIFC/CFETS; not the CFETS site itself.'),
  ('CBW_PBOC_LPR_5Y', 'China 5-year-plus Loan Prime Rate', '5-year-plus LPR, fixed monthly (chinadata.live: china-lpr-5y)', (SELECT id FROM data_sources WHERE name = 'chinadata.live'), 'monthly', 'monthly', '%', 'percent', 'secondary', 'macro_regime', 40, 'Republished by chinadata.live from NIFC/CFETS; not the CFETS site itself.'),
  ('CBW_ECB_M2_MEUR', 'Euro area M2', 'Monetary aggregate M2, euro area, outstanding at month end, EUR millions (ECB: BSI.M.U2.Y.V.M20.X.1.U2.2300.Z01.E)', (SELECT id FROM data_sources WHERE name = 'ECB'), 'monthly', 'monthly', 'EUR mn', 'millions EUR', 'secondary', 'liquidity', 45, 'ECB Data Portal. Latest month is provisional.'),
  ('CBW_BOJ_M2_TRJPY', 'Japan M2', 'M2 average amounts outstanding, trillion JPY (BoJ: MD02 MAM1NAM2M2MO)', (SELECT id FROM data_sources WHERE name = 'Bank of Japan'), 'monthly', 'monthly', 'JPY tn', 'trillion JPY', 'secondary', 'liquidity', 45, 'Average over the month, not month end.'),
  ('CBW_BOE_M4EX_MN_GBP', 'UK M4ex', 'M4 excluding intermediate OFCs, seasonally adjusted, GBP millions (BoE IADB: RPMB53Q). The Bank of England headline broad money measure.', (SELECT id FROM data_sources WHERE name = 'Bank of England'), 'monthly', 'monthly', 'GBP mn', 'millions GBP', 'secondary', 'liquidity', 50, 'Not M2. M4ex is the UK broad money aggregate.'),
  ('CBW_CN_M2_TRCNY', 'China M2', 'M2 money supply, trillion CNY (chinadata.live: china-m2-money-supply)', (SELECT id FROM data_sources WHERE name = 'chinadata.live'), 'monthly', 'monthly', 'CNY tn', 'trillion CNY', 'secondary', 'liquidity', 45, 'Republished by chinadata.live from PBC figures; not the PBC site itself.'),
  ('CBW_GOLD_TONNES_US', 'United States official gold reserves', 'Official reserve assets, gold volume converted from fine troy ounces to tonnes (IMF IRFCL: IRFCLDT1_IRFCL56V_FTO)', (SELECT id FROM data_sources WHERE name = 'IMF IRFCL'), 'monthly', 'monthly', 't', 'tonnes', 'secondary', 'de_dollarization', 60, 'IMF International Reserves and Foreign Currency Liquidity template, self-reported by each country. Not World Gold Council data.'),
  ('CBW_GOLD_TONNES_EA', 'Euro area (Eurosystem) official gold reserves', 'Official reserve assets, gold volume converted from fine troy ounces to tonnes (IMF IRFCL: IRFCLDT1_IRFCL56V_FTO)', (SELECT id FROM data_sources WHERE name = 'IMF IRFCL'), 'monthly', 'monthly', 't', 'tonnes', 'secondary', 'de_dollarization', 60, 'IMF International Reserves and Foreign Currency Liquidity template, self-reported by each country. Not World Gold Council data.'),
  ('CBW_GOLD_TONNES_JP', 'Japan official gold reserves', 'Official reserve assets, gold volume converted from fine troy ounces to tonnes (IMF IRFCL: IRFCLDT1_IRFCL56V_FTO)', (SELECT id FROM data_sources WHERE name = 'IMF IRFCL'), 'monthly', 'monthly', 't', 'tonnes', 'secondary', 'de_dollarization', 60, 'IMF International Reserves and Foreign Currency Liquidity template, self-reported by each country. Not World Gold Council data.'),
  ('CBW_GOLD_TONNES_GB', 'United Kingdom official gold reserves', 'Official reserve assets, gold volume converted from fine troy ounces to tonnes (IMF IRFCL: IRFCLDT1_IRFCL56V_FTO)', (SELECT id FROM data_sources WHERE name = 'IMF IRFCL'), 'monthly', 'monthly', 't', 'tonnes', 'secondary', 'de_dollarization', 60, 'IMF International Reserves and Foreign Currency Liquidity template, self-reported by each country. Not World Gold Council data.'),
  ('CBW_GOLD_TONNES_IN', 'India official gold reserves', 'Official reserve assets, gold volume converted from fine troy ounces to tonnes (IMF IRFCL: IRFCLDT1_IRFCL56V_FTO)', (SELECT id FROM data_sources WHERE name = 'IMF IRFCL'), 'monthly', 'monthly', 't', 'tonnes', 'secondary', 'de_dollarization', 60, 'IMF International Reserves and Foreign Currency Liquidity template, self-reported by each country. Not World Gold Council data.'),
  ('CBW_GOLD_TONNES_CN', 'China official gold reserves', 'Official reserve assets, gold volume converted from fine troy ounces to tonnes (IMF IRFCL: IRFCLDT1_IRFCL56V_FTO)', (SELECT id FROM data_sources WHERE name = 'IMF IRFCL'), 'monthly', 'monthly', 't', 'tonnes', 'secondary', 'de_dollarization', 60, 'IMF International Reserves and Foreign Currency Liquidity template, self-reported by each country. Not World Gold Council data.')
ON CONFLICT (id) DO NOTHING;

-- Crons: daily data at 06:45 UTC (after ingest-fred at 06:00); weekly calendar re-verify Mondays 05:30 UTC.
SELECT cron.schedule('cb-watch-data-daily', '45 6 * * *', $$
  SELECT net.http_post(
    url := 'https://debdriyzfcwvgrhzzzre.supabase.co/functions/v1/ingest-cb-watch?task=all',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || COALESCE(
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1),
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SERVICE_ROLE_KEY' LIMIT 1)
      ),
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$$);

SELECT cron.schedule('cb-watch-calendar-weekly', '30 5 * * 1', $$
  SELECT net.http_post(
    url := 'https://debdriyzfcwvgrhzzzre.supabase.co/functions/v1/ingest-cb-watch?task=calendar',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || COALESCE(
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SUPABASE_SERVICE_ROLE_KEY' LIMIT 1),
        (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'SERVICE_ROLE_KEY' LIMIT 1)
      ),
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'CRON_SECRET' LIMIT 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
$$);
