-- India M3 (RBI DBIE Table 6, fortnightly, rupees crore -> trillion INR), read from the dbie.rbihub.in JSON mirror.
INSERT INTO data_sources (name, api_endpoint, auth_type, metadata) VALUES
  ('RBI DBIE', 'https://dbie.rbihub.in/data', 'none', '{"note":"static JSON mirror of the RBI DBIE portal"}'::jsonb)
ON CONFLICT (name) DO NOTHING;

INSERT INTO metrics (id, name, description, source_id, native_frequency, display_frequency, unit, unit_label, tier, category, expected_interval_days, methodology_note) VALUES
  ('CBW_IN_M3_TRINR', 'India M3', 'Broad money M3 outstanding, trillion INR (RBI DBIE Table 6, Money stock measures; fortnightly)', (SELECT id FROM data_sources WHERE name = 'RBI DBIE'), 'weekly', 'weekly', 'INR tn', 'trillion INR', 'secondary', 'liquidity', 20, 'RBI M3 is the headline broad money aggregate. Read from dbie.rbihub.in, a JSON mirror of RBI DBIE; not the RBI portal itself. Fortnightly, revised in later releases.')
ON CONFLICT (id) DO NOTHING;
