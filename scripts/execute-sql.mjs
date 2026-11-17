import fs from 'fs';
import https from 'https';

const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!token) {
  console.error("Error: SUPABASE_ACCESS_TOKEN environment variable is required.");
  process.exit(1);
}
const projectRef = 'debdriyzfcwvgrhzzzre';
const sqlPath = './supabase/migrations/20260409000030_finalize_monetization_metrics.sql';

const query = fs.readFileSync(sqlPath, 'utf8');

const data = JSON.stringify({ query });

const options = {
  hostname: 'api.supabase.com',
  path: `/v1/projects/${projectRef}/database/query`,
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(data)
  }
};

const req = https.request(options, res => {
  let body = '';
  res.on('data', d => body += d);
  res.on('end', () => console.log('STATUS:', res.statusCode, body));
});

req.on('error', e => console.error(e));
req.write(data);
req.end();
