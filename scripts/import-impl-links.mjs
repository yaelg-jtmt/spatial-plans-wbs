import fs from 'node:fs';

const DRY_RUN = process.env.DRY_RUN !== '0';

const PLAN_IDS = {
  'גילה': '11',
  'אורנים': '14',
  'ארמון הנציב': '24'
};

const csv = fs.readFileSync(
  'data/overlap-candidates.csv',
  'utf8'
).replace(/^\uFEFF/, '');
function parseCSV(text) {
  const rows = [];
  let row = [], value = '', quoted = false;

  for (let i = 0; i < text.length; i++) {
    const c = text[i];

    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = !quoted;
      }
    } else if (c === ',' && !quoted) {
      row.push(value);
      value = '';
    } else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(value);
      rows.push(row);
      row = [];
      value = '';
    } else {
      value += c;
    }
  }

  if (quoted) throw new Error('Unclosed CSV quote');
  if (row.length || value) {
    row.push(value);
    rows.push(row);
  }

  const headers = rows.shift();
  return rows.map(values => {
    if (values.length !== headers.length) {
      throw new Error('Invalid CSV row');
    }
    return Object.fromEntries(headers.map((key, i) => [key, values[i]]));
  });
}

const candidates = parseCSV(csv).map(row => ({
  plan_id: PLAN_IDS[row.plan],
  project_key: row.project_source + '#' + row.project_index,
  pl_number: row.pl_number,
  link_status: 'candidate'
}));

console.log('Candidates:', candidates.length);
console.log('Unique:', new Set(
  candidates.map(x =>
    x.plan_id + '|' + x.project_key + '|' + x.pl_number
  )
).size);
const unique = new Map();

for (const row of candidates) {
  if (!row.plan_id || !row.project_key || !row.pl_number) {
    throw new Error('Missing required link field');
  }

  const key = JSON.stringify([
    row.plan_id,
    row.project_key,
    row.pl_number
  ]);

  if (!unique.has(key)) unique.set(key, row);
}

console.log('Valid unique candidates:', unique.size);

if (unique.size !== 3537) {
  throw new Error('Unexpected candidate count: ' + unique.size);
}

if (DRY_RUN) {
  console.log('DRY_RUN: no data written to Supabase');
} else {
  const SB_URL = process.env.SUPABASE_URL;
  const SB_KEY = process.env.SUPABASE_SERVICE_KEY;

  if (!SB_URL || !SB_KEY) {
    throw new Error('Missing Supabase credentials');
  }

  const rows = [...unique.values()];

  for (let i = 0; i < rows.length; i += 500) {
    const batch = rows.slice(i, i + 500);

    const response = await fetch(
      SB_URL.replace(/\/$/, '') +
      '/rest/v1/impl_links?on_conflict=plan_id,project_key,pl_number',
      {
        method: 'POST',
        headers: {
          apikey: SB_KEY,
          Authorization: 'Bearer ' + SB_KEY,
          'Content-Type': 'application/json',
          Prefer: 'resolution=ignore-duplicates,return=minimal'
        },
        body: JSON.stringify(batch)
      }
    );

    if (!response.ok) {
      throw new Error(
        'Supabase ' + response.status + ': ' + await response.text()
      );
    }

    console.log('Imported', Math.min(i + 500, rows.length), '/', rows.length);
  }

  console.log('DONE: candidates imported');
}