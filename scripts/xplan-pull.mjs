import fs from 'node:fs';

const XPLAN = 'https://ags.iplan.gov.il/arcgisiplan/rest/services/PlanningPublic/Xplan/MapServer/1/query';
const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_KEY || '';
const DRY = process.env.DRY_RUN === '1';
if (!DRY && (!SB_URL || !SB_KEY)) { console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_KEY'); process.exit(1); }

const FIELDS_FULL = ['pl_number', 'pl_name', 'station_desc', 'internet_short_status', 'pl_by_auth_of', 'quantity_delta_120', 'pl_url',
  'last_update_date', 'depositing_date', 'pl_last_deposit_date', 'pl_date_advertise', 'open_date'];
const FIELDS_BASE = FIELDS_FULL.filter(f => f !== 'pl_by_auth_of' && f !== 'quantity_delta_120');

async function xp(params) {
  const body = new URLSearchParams({ f: 'json', ...params }).toString();
  const MAX = 5;
  for (let attempt = 1; attempt <= MAX; attempt++) {
    let retryable = false, err;
    try {
      const r = await fetch(XPLAN, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
      if (!r.ok) { retryable = r.status >= 500; err = new Error('XPLAN HTTP ' + r.status); }
      else {
        const j = await r.json();
        if (!j.error) return j;
        retryable = Number(j.error.code) >= 500;
        err = new Error('XPLAN error ' + JSON.stringify(j.error));
      }
    } catch (e) { retryable = true; err = e; }
    if (!retryable || attempt === MAX) throw err;
    console.log('retry', attempt, '/', MAX - 1, '-', String(err.message).slice(0, 80));
    await new Promise(res => setTimeout(res, 3000 * attempt));
  }
}

const day = v => (typeof v === 'number' ? new Date(v).toISOString().slice(0, 10) : null);
const txt = v => (v === null || v === undefined || v === '' ? null : String(v));

async function collectIds(spaces) {
  const ids = new Set();
  for (const s of spaces) {
    const j = await xp({ where: '1=1', geometry: JSON.stringify({ rings: s.rings, spatialReference: { wkid: 2039 } }), geometryType: 'esriGeometryPolygon', inSR: '2039', spatialRel: 'esriSpatialRelIntersects', returnIdsOnly: 'true' });
    (j.objectIds || []).forEach(i => ids.add(i));
    console.log('space', s.id, s.name, (j.objectIds || []).length);
  }
  return [...ids];
}

async function fetchAttrs(ids) {
  let fields = FIELDS_FULL;
  const rows = [];
  for (let i = 0; i < ids.length; i += 500) {
    const chunk = ids.slice(i, i + 500);
    let j;
    try { j = await xp({ objectIds: chunk.join(','), outFields: fields.join(','), returnGeometry: 'false' }); }
    catch (e) {
      if (fields === FIELDS_FULL) { console.log('Falling back to base fields:', e.message.slice(0, 160)); fields = FIELDS_BASE; j = await xp({ objectIds: chunk.join(','), outFields: fields.join(','), returnGeometry: 'false' }); }
      else throw e;
    }
    for (const f of j.features || []) rows.push(f.attributes);
    console.log('fetched', Math.min(i + 500, ids.length), '/', ids.length);
  }
  return rows;
}

function toRow(a, now) {
  return {
    pl_number: txt(a.pl_number), pl_name: txt(a.pl_name), station_desc: txt(a.station_desc), internet_short_status: txt(a.internet_short_status),
    authority: txt(a.pl_by_auth_of), units_delta: typeof a.quantity_delta_120 === 'number' ? a.quantity_delta_120 : null, pl_url: txt(a.pl_url),
    last_update_date: day(a.last_update_date), depositing_date: day(a.depositing_date), last_deposit_date: day(a.pl_last_deposit_date),
    advertise_date: day(a.pl_date_advertise), open_date: day(a.open_date), last_seen_at: now, is_missing: false
  };
}

async function sb(path, opts) {
  const r = await fetch(SB_URL + '/rest/v1/' + path, { ...opts, headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json', ...(opts && opts.headers) } });
  if (!r.ok) throw new Error('Supabase ' + r.status + ' ' + (await r.text()).slice(0, 300));
  return r;
}

const spaces = JSON.parse(fs.readFileSync('data/xp-spaces.json', 'utf8'));
const ids = await collectIds(spaces);
console.log('unique objectIds:', ids.length);
const attrs = await fetchAttrs(ids);
const now = new Date().toISOString();
const byNum = new Map();
let skipped = 0;
for (const a of attrs) { const row = toRow(a, now); if (!row.pl_number) { skipped++; continue; } byNum.set(row.pl_number, row); }
const rows = [...byNum.values()];
console.log('rows:', rows.length, 'skipped without pl_number:', skipped, 'duplicates merged:', attrs.length - skipped - rows.length);

if (DRY) { console.log('DRY_RUN sample:', JSON.stringify(rows.slice(0, 2))); process.exit(0); }

for (let i = 0; i < rows.length; i += 500) {
  await sb('impl_tabas?on_conflict=pl_number', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 500)) });
  console.log('upserted', Math.min(i + 500, rows.length), '/', rows.length);
}
const c = await sb('impl_tabas?select=pl_number', { method: 'HEAD', headers: { Prefer: 'count=exact' } });
console.log('rows in impl_tabas:', c.headers.get('content-range'));