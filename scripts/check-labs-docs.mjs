import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Offline snapshot check, never a claim that Drive or neighbors are current.
const receipt = JSON.parse(readFileSync('docs/labs/sync-manifest.json', 'utf8'));
assert.equal(receipt.schema, 'labs.docs-receipt/1');
assert.equal(new Set(receipt.files.map(f => f.path)).size, receipt.files.length);
assert.equal(new Set(receipt.files.map(f => f.driveId)).size, receipt.files.length);
for (const file of receipt.files) {
  assert.match(file.path, /^docs\/(labs|exchange)\/[\w.-]+\.md$/);
  const bytes = readFileSync(file.path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), file.sha256,
    `${file.path}: changed since exchange; reconcile and update receipt (or record pending sync debt)`);
  assert.equal(createHash('md5').update(bytes).digest('hex'), file.driveMd5,
    `${file.path}: no longer equals recorded Drive snapshot`);
}
console.log(`LABS docs: ${receipt.files.length} local files match recorded exchange snapshot; no live network/adoption check.`);
