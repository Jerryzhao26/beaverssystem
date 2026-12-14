import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { encodeGistData, decodeGistData } from '../src/utils/gistCodec';

test('small and existing plain JSON remain compatible', async () => {
  const data = { classes: [], students: [], scoreRecords: [], note: '复习考试' };
  assert.equal(await encodeGistData(data), JSON.stringify(data));
  assert.deepEqual(await decodeGistData(JSON.stringify(data, null, 2)), data);
});

test('large timetable and score snapshots round trip below the inline API limit', async () => {
  const data = { classes: [], students: [], scoreRecords: [{ id: 'score', score: 36, maxScore: 40 }],
    scheduling: { schedules: Array.from({ length: 8000 }, (_, i) => ({ id: `lesson-${i}`, modifiedAt: i,
      value: { content: 'Big English 复习考试，词汇与句型。'.repeat(8), date: '2026-12-14' } })) } };
  assert.ok(new TextEncoder().encode(JSON.stringify(data)).length > 1_000_000);
  const encoded = await encodeGistData(data);
  assert.equal(JSON.parse(encoded).format, 'beavers-gzip-base64-v1');
  assert.ok(encoded.length < 900 * 1024);
  assert.deepEqual(await decodeGistData(encoded), data);
});

test('invalid compressed contents fail rather than becoming an empty database', async () => {
  await assert.rejects(decodeGistData(JSON.stringify({ format: 'beavers-gzip-base64-v1', payload: 'broken!' })));
  await assert.rejects(decodeGistData(JSON.stringify({ format: 'beavers-gzip-base64-v1' })), /缺少有效内容/);
});

test('oversized incompressible data is rejected before uploading', async () => {
  await assert.rejects(encodeGistData({ payload: randomBytes(1024 * 1024).toString('base64') }), /超过安全大小/);
});
