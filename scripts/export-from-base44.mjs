#!/usr/bin/env node
// Export data from MasterTech Connect Base44 app into ./data/*.json.
//
// Base44 SDK calls /api/apps/{appId}/entities/{Entity} against the app host.
// This script does the same, paginating until all rows are pulled.
//
// Required env vars:
//   BASE44_APP_ID        — 6a1c741fd48b351a9eb746ea
//   BASE44_APP_BASE_URL  — https://master-tech-sync.base44.app
//   BASE44_ACCESS_TOKEN  — from browser localStorage: base44_access_token
//
// Usage:
//   BASE44_APP_ID=6a1c741fd48b351a9eb746ea \
//   BASE44_APP_BASE_URL=https://master-tech-sync.base44.app \
//   BASE44_ACCESS_TOKEN=<token> \
//     node scripts/export-from-base44.mjs

import { writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, '..', 'data');
if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });

const { BASE44_APP_ID, BASE44_APP_BASE_URL, BASE44_ACCESS_TOKEN } = process.env;
if (!BASE44_APP_ID || !BASE44_APP_BASE_URL || !BASE44_ACCESS_TOKEN) {
  console.error('Missing env: BASE44_APP_ID, BASE44_APP_BASE_URL, BASE44_ACCESS_TOKEN');
  process.exit(1);
}

const ENTITY_URL = (entity) =>
  `${BASE44_APP_BASE_URL.replace(/\/$/, '')}/api/apps/${BASE44_APP_ID}/entities/${entity}`;

// Map Base44 entity names → D1 table names
const ENTITIES = [
  { remote: 'WorkOrder',      table: 'work_orders' },
  { remote: 'DamageReport',   table: 'damage_reports' },
  { remote: 'LearningReport', table: 'learning_reports' },
  { remote: 'AssistRequest',  table: 'assist_requests' },
  { remote: 'Notification',   table: 'notifications' },
  // Users: Base44 may use a different auth endpoint. Try 'User' entity.
  { remote: 'User',           table: 'users' },
];

const fetchAll = async (entity) => {
  const rows = [];
  let offset = 0;
  const pageSize = 200;
  while (true) {
    const url = `${ENTITY_URL(entity)}?limit=${pageSize}&offset=${offset}`;
    console.log(`  GET ${url}`);
    const res = await fetch(url, {
      headers: { authorization: `Bearer ${BASE44_ACCESS_TOKEN}`, 'X-App-Id': BASE44_APP_ID },
    });
    if (!res.ok) {
      const text = await res.text();
      if (res.status === 404) {
        console.warn(`  → 404 (entity may not exist or endpoint differs): ${text.slice(0, 200)}`);
        return [];
      }
      throw new Error(`${entity} fetch failed (${res.status}) ${text}`);
    }
    const batch = await res.json();
    if (!Array.isArray(batch) || batch.length === 0) break;
    rows.push(...batch);
    console.log(`  → got ${batch.length} rows (total: ${rows.length})`);
    if (batch.length < pageSize) break;
    offset += pageSize;
  }
  return rows;
};

for (const { remote, table } of ENTITIES) {
  try {
    console.log(`\nExporting ${remote}...`);
    const rows = await fetchAll(remote);
    if (rows.length === 0) {
      console.log(`  → 0 rows, skipping`);
      continue;
    }
    const out = join(DATA_DIR, `${table}.json`);
    writeFileSync(out, JSON.stringify(rows, null, 2));
    console.log(`  → ${rows.length} rows written to ${out}`);
  } catch (e) {
    console.error(`\n${remote} FAILED:`, e.message);
  }
}

console.log('\nDone. Next:\n  node scripts/import-to-d1.mjs');
