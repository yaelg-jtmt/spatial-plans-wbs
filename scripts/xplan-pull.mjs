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

const STATUS_FIELDS = ['station_desc', 'internet_short_status'];
const OTHER_FIELDS = ['pl_name', 'authority', 'units_delta', 'depositing_date', 'last_deposit_date', 'advertise_date', 'open_date'];
const norm = v => (v === null || v === undefined ? '' : String(v));
const MAX_CHANGES = Number(process.env.MAX_CHANGES || 500);

async function loadExisting() {
  const out = [];
  for (let off = 0; ; off += 1000) {
    const r = await sb('impl_tabas?select=*&order=pl_number&limit=1000&offset=' + off, { method: 'GET' });
    const page = await r.json();
    out.push(...page);
    if (page.length < 1000) break;
  }
  return out;
}

function diff(existing, rows) {
  const old = new Map(existing.map(r => [r.pl_number, r]));
  const cur = new Map(rows.map(r => [r.pl_number, r]));
  const events = [];
  const ev = (pl, type, field, o, n) => events.push({ pl_number: pl, change_type: type, field_name: field, old_value: o, new_value: n });
  for (const [pl, n] of cur) {
    const o = old.get(pl);
    if (!o) { ev(pl, 'new', null, null, n.station_desc); continue; }
    if (o.is_missing) ev(pl, 'field_changed', 'is_missing', 'true', 'false');
    for (const f of STATUS_FIELDS) if (norm(o[f]) !== norm(n[f])) ev(pl, 'status_changed', f, norm(o[f]) || null, norm(n[f]) || null);
    for (const f of OTHER_FIELDS) if (norm(o[f]) !== norm(n[f])) ev(pl, 'field_changed', f, norm(o[f]) || null, norm(n[f]) || null);
  }
  const gone = [];
  for (const [pl, o] of old) if (!cur.has(pl) && !o.is_missing) { ev(pl, 'missing', null, o.station_desc, null); gone.push({ ...o, is_missing: true }); }
  return { events, gone };
}

const plusDays = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

function buildAlerts(events, nameOf, linked) {
  const alerts = [];
  const statusByPl = new Map();
  for (const e of events) {
    const pl = e.pl_number, nm = nameOf(pl) ? ' - ' + nameOf(pl) : '';
    if (e.change_type === 'new') alerts.push({ ev: e, kind: 'risk', alert_type: 'new_taba', severity: 'medium', pl_number: pl, title: 'תב״ע חדשה בתחום התכניות: ' + pl + nm });
    else if (e.change_type === 'missing') alerts.push({ ev: e, kind: 'risk', alert_type: 'taba_missing', severity: 'high', pl_number: pl, title: 'תב״ע נעלמה מהנתונים: ' + pl + nm });
    else if (e.change_type === 'status_changed') {
      const prev = statusByPl.get(pl);
      if (!prev || (e.field_name === 'station_desc' && prev.field_name !== 'station_desc')) statusByPl.set(pl, e);
    }
  }
  for (const [pl, e] of statusByPl) {
    const nm = nameOf(pl) ? ' - ' + nameOf(pl) : '';
    alerts.push({ ev: e, kind: 'risk', alert_type: 'status_changed', severity: linked.has(pl) ? 'high' : 'medium', pl_number: pl,
      title: 'שינוי סטטוס בתב״ע ' + pl + nm + ': ' + (e.old_value || '-') + ' <- ' + (e.new_value || '-') });
  }
  return alerts;
}

const evKey = e => e.pl_number + '|' + e.change_type + '|' + (e.field_name || '');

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

const canCompare = !!(SB_URL && SB_KEY);
if (DRY && !canCompare) { console.log('DRY_RUN sample:', JSON.stringify(rows.slice(0, 2))); process.exit(0); }

const existing = await loadExisting();
console.log('existing rows in impl_tabas:', existing.length);

let events = [], gone = [];
if (existing.length === 0) console.log('First load (baseline): no change events created.');
else {
  if (rows.length < existing.length * 0.9) throw new Error('Pulled rows (' + rows.length + ') are under 90% of existing (' + existing.length + '). Aborting without writing.');
  ({ events, gone } = diff(existing, rows));
  const by = {};
  events.forEach(e => { const k = e.change_type + (e.field_name ? ':' + e.field_name : ''); by[k] = (by[k] || 0) + 1; });
  console.log('change events:', events.length, JSON.stringify(by));
  if (events.length > MAX_CHANGES) throw new Error('Too many changes (' + events.length + ' > ' + MAX_CHANGES + '). Aborting without writing.');
  events.slice(0, 5).forEach(e => console.log(' sample:', JSON.stringify(e)));
}

const nameMap = new Map(existing.map(r => [r.pl_number, r.pl_name]));
rows.forEach(r => nameMap.set(r.pl_number, r.pl_name));
let linked = new Set();
if (events.length && canCompare) linked = new Set((await (await sb('impl_links?select=pl_number&link_status=eq.approved', { method: 'GET' })).json()).map(r => r.pl_number));
const alerts = buildAlerts(events, pl => nameMap.get(pl), linked);
const autoTasks = alerts.filter(a => a.severity === 'high').length;
if (events.length) console.log('alerts:', alerts.length, '| auto tasks (high):', autoTasks, '| approved links:', linked.size);
alerts.slice(0, 5).forEach(a => console.log(' alert:', a.severity, a.title));

if (DRY) { console.log('DRY_RUN: nothing written.'); process.exit(0); }

const REP = { Prefer: 'return=representation' };
const eventId = new Map();
for (let i = 0; i < events.length; i += 500) {
  const saved = await (await sb('impl_change_events', { method: 'POST', headers: REP, body: JSON.stringify(events.slice(i, i + 500)) })).json();
  saved.forEach(r => eventId.set(evKey(r), r.id));
}
if (events.length) console.log('events written:', events.length);

if (alerts.length) {
  const alertRows = alerts.map(a => ({ kind: a.kind, alert_type: a.alert_type, severity: a.severity, pl_number: a.pl_number, event_id: eventId.get(evKey(a.ev)) || null, title: a.title }));
  const alertByEvent = new Map();
  for (let i = 0; i < alertRows.length; i += 500) {
    const saved = await (await sb('impl_alerts', { method: 'POST', headers: REP, body: JSON.stringify(alertRows.slice(i, i + 500)) })).json();
    saved.forEach(r => alertByEvent.set(r.event_id, r.id));
  }
  console.log('alerts written:', alertRows.length);
  const taskRows = alertRows.filter(a => a.severity === 'high' && alertByEvent.has(a.event_id))
    .map(a => ({ alert_id: alertByEvent.get(a.event_id), title: 'לבדוק: ' + a.title, description: 'נוצר אוטומטית מהתראה בחשיבות גבוהה.', track: 'internal', due_date: plusDays(7) }));
  if (taskRows.length) {
    await sb('impl_tasks', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(taskRows) });
    console.log('tasks written:', taskRows.length);
  }
}

for (let i = 0; i < rows.length; i += 500) {
  await sb('impl_tabas?on_conflict=pl_number', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(rows.slice(i, i + 500)) });
  console.log('upserted', Math.min(i + 500, rows.length), '/', rows.length);
}
for (let i = 0; i < gone.length; i += 500) {
  await sb('impl_tabas?on_conflict=pl_number', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(gone.slice(i, i + 500)) });
}
if (gone.length) console.log('marked missing:', gone.length);
const c = await sb('impl_tabas?select=pl_number', { method: 'HEAD', headers: { Prefer: 'count=exact' } });
console.log('rows in impl_tabas:', c.headers.get('content-range'));