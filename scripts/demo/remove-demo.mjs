#!/usr/bin/env node
// Deletes the S3 objects (photos, avatars) that belonged to the demo accounts. Node 20+, no deps.
// The database rows are removed by remove-demo.sql; run this script's "keys" step BEFORE that SQL,
// because afterwards nothing points at the objects any more.
//
//   1) list the keys (needs psql on PATH and DATABASE_URL; read-only):
//        node scripts/demo/remove-demo.mjs keys > demo-object-keys.txt
//      (same as: psql "$DATABASE_URL" -At -f scripts/demo/demo-object-keys.sql)
//   2) psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/demo/remove-demo.sql
//   3) preview, then delete the objects:
//        S3_ENDPOINT=http://localhost:8333 S3_BUCKET=kendli-media S3_ACCESS_KEY=... S3_SECRET_KEY=... \
//          node scripts/demo/remove-demo.mjs delete demo-object-keys.txt            (dry run)
//        ... node scripts/demo/remove-demo.mjs delete demo-object-keys.txt --execute
//
// Run step 3 on the server (the S3 endpoint is not public). Only keys under listings/ and avatars/
// are accepted, so a wrong input file cannot touch anything else in the bucket.
import { spawnSync } from 'node:child_process';
import { createHash, createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const [cmd, file, flag] = process.argv.slice(2);

if (cmd === 'keys') {
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is not set'); process.exit(1); }
  const r = spawnSync('psql', [process.env.DATABASE_URL, '-At', '-v', 'ON_ERROR_STOP=1', '-f', join(HERE, 'demo-object-keys.sql')], { stdio: ['ignore', 'inherit', 'inherit'] });
  process.exit(r.status ?? 1);
}

if (cmd !== 'delete' || !file) {
  console.error('usage: remove-demo.mjs keys > keys.txt | remove-demo.mjs delete <keys.txt> [--execute]');
  process.exit(1);
}

const SAFE_KEY = /^(listings\/[0-9a-f-]{36}\/[0-9a-f-]{36}\/(1600|960|400)\.webp|avatars\/[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp)$/;
const keys = (await readFile(file, 'utf8')).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const bad = keys.filter((k) => !SAFE_KEY.test(k));
if (bad.length) {
  console.error(`refusing: ${bad.length} line(s) are not demo photo/avatar keys, e.g. ${bad[0]}`);
  process.exit(1);
}
const execute = flag === '--execute';
if (!execute) {
  for (const k of keys) console.log(`would delete ${k}`);
  console.log(`${keys.length} object(s). Re-run with --execute to delete them.`);
  process.exit(0);
}

const { S3_ENDPOINT, S3_BUCKET = 'kendli-media', S3_ACCESS_KEY, S3_SECRET_KEY, S3_REGION = 'us-east-1' } = process.env;
if (!S3_ENDPOINT || !S3_ACCESS_KEY || !S3_SECRET_KEY) {
  console.error('set S3_ENDPOINT, S3_ACCESS_KEY and S3_SECRET_KEY (and S3_BUCKET if not kendli-media)');
  process.exit(1);
}

const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const hmac = (k, s) => createHmac('sha256', k).update(s).digest();
const encodeKey = (k) => k.split('/').map((p) => encodeURIComponent(p)).join('/');

/** Path-style DELETE signed with AWS Signature V4 (what SeaweedFS/MinIO/S3 accept). */
async function deleteObject(key) {
  const url = new URL(`${S3_ENDPOINT.replace(/\/+$/, '')}/${S3_BUCKET}/${encodeKey(key)}`);
  const amzDate = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const day = amzDate.slice(0, 8);
  const payloadHash = sha256('');
  const canonical = ['DELETE', url.pathname, '', `host:${url.host}`, `x-amz-content-sha256:${payloadHash}`, `x-amz-date:${amzDate}`, '',
    'host;x-amz-content-sha256;x-amz-date', payloadHash].join('\n');
  const scope = `${day}/${S3_REGION}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonical)].join('\n');
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${S3_SECRET_KEY}`, day), S3_REGION), 's3'), 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(toSign).digest('hex');
  const res = await fetch(url, {
    method: 'DELETE',
    headers: {
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      authorization: `AWS4-HMAC-SHA256 Credential=${S3_ACCESS_KEY}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
    },
  });
  if (!res.ok && res.status !== 404) throw new Error(`${res.status} ${await res.text()}`);
}

let failed = 0;
for (const k of keys) {
  try { await deleteObject(k); console.log(`deleted ${k}`); } catch (e) { failed++; console.error(`FAILED ${k}: ${e.message}`); }
}
console.log(`${keys.length - failed}/${keys.length} deleted`);
process.exit(failed ? 2 : 0);
