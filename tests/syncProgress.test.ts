import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readGistResponse } from '../src/utils/gistTransport';
import { pullDataFromGist, pushDataToGistWithSmartMerge, DEFAULT_GIST_FILENAME as filename } from '../src/utils/gistSync';
import type { GistSyncProgress } from '../src/utils/gistSync';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
const gist = '0123456789abcdef0123456789abcdef';
const db = () => ({ classes: [], students: [], scoreRecords: [], levels: [], units: [], teachers: [], weakPointCategories: [] });
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });

test('history downloads overlap with at most three requests and preserve every change', async () => {
  let active = 0, peak = 0;
  const files: Record<string, unknown> = { [filename]: { content: JSON.stringify(db()) } };
  for (let i = 0; i < 7; i++) files[filename + `.changes.${i}.json`] = { truncated: true, raw_url: `https://example.test/history/${i}` };
  const updates: GistSyncProgress[] = [];
  globalThis.fetch = (async url => {
    if (String(url).startsWith('https://api.github.com/')) return response({ files });
    const id = new URL(String(url)).pathname.split('/').at(-1)!;
    active++; peak = Math.max(peak, active);
    await new Promise(resolve => setTimeout(resolve, Number(id) % 2 ? 1 : 5));
    active--;
    return response({ ...db(), classes: [{ id, name: `班级${id}`, updatedAt: 1 }] });
  }) as typeof fetch;
  const result = await pullDataFromGist('test-token', gist, filename, value => updates.push(value));
  assert.equal(result.success, true);
  assert.equal(peak, 3);
  assert.deepEqual(result.data.classes.map((value: any) => value.id).sort(), ['0', '1', '2', '3', '4', '5', '6']);
  assert.equal(updates.filter(value => value.phase === 'files').at(-1)?.completedFiles, 8);
});

test('a failed parallel batch settles before the terminal error and never uploads', async () => {
  const updates: GistSyncProgress[] = [];
  let patches = 0;
  let active = 0;
  globalThis.fetch = (async (url: any, init: RequestInit = {}) => {
    if (init.method === 'PATCH') { patches++; return response({}); }
    if (String(url).startsWith('https://api.github.com/')) return response({ files: {
      [filename]: { content: JSON.stringify(db()) },
      [filename + '.changes.a.json']: { truncated: true, raw_url: 'https://example.test/fail' },
      [filename + '.changes.b.json']: { truncated: true, raw_url: 'https://example.test/slow' }
    } });
    if (String(url).includes('/fail')) return response({}, 503);
    active++;
    await new Promise(resolve => setTimeout(resolve, 5));
    active--;
    return response(db());
  }) as typeof fetch;
  const result = await pushDataToGistWithSmartMerge('test-token', gist, db(), filename, false, value => updates.push(value));
  assert.equal(result.success, false);
  assert.equal(active, 0);
  assert.equal(patches, 0);
  assert.equal(updates.at(-1)?.phase, 'error');
});

test('a stalled response body has a bounded wait and writes are not automatically retried', async () => {
  let requests = 0;
  let signal: AbortSignal | undefined;
  globalThis.fetch = (async (_url, init) => {
    requests++; signal = init?.signal as AbortSignal;
    return new Response(new ReadableStream({ start() {} }));
  }) as typeof fetch;
  await assert.rejects(readGistResponse('https://example.test/mock', { method: 'PATCH' }, '上传云端数据', res => res.text(), 10), /云端是否已收到尚不能确认/);
  assert.equal(requests, 1);
  assert.equal(signal?.aborted, true);
});

test('a stalled connection times out with a read-specific message', async () => {
  globalThis.fetch = (() => new Promise(() => {})) as typeof fetch;
  await assert.rejects(readGistResponse('https://example.test/mock', { method: 'GET' }, '读取云端目录', res => res.text(), 10), /请检查网络连接后重试/);
});

test('pull reports real file counts including truncated files', async () => {
  const updates: GistSyncProgress[] = [];
  globalThis.fetch = (async url => String(url).startsWith('https://api.github.com/')
    ? response({ files: {
      [filename]: { content: JSON.stringify(db()) },
      [filename + '.changes.one.json']: { truncated: true, raw_url: 'https://example.test/change' }
    } }) : response(db())) as typeof fetch;
  const result = await pullDataFromGist('test-token', gist, filename, value => updates.push(value));
  assert.equal(result.success, true);
  assert.deepEqual(updates.filter(value => value.phase === 'files').map(value => [value.completedFiles, value.totalFiles]), [[0, 2], [1, 2], [2, 2]]);
  assert.equal(updates.at(-1)?.phase, 'complete');
  assert.ok(updates.at(-1)?.finishedAt);
});

test('smart sync shows merge and upload, waits for confirmation and normalizes the token for both requests', async () => {
  const updates: GistSyncProgress[] = [];
  let releaseUpload!: (res: Response) => void;
  let announceUpload!: () => void;
  const uploading = new Promise<void>(resolve => { announceUpload = resolve; });
  globalThis.fetch = (async (_url: any, init: RequestInit = {}) => {
    assert.equal((init.headers as Record<string, string>).Authorization, 'Bearer test-token');
    if (init.method === 'PATCH') {
      announceUpload();
      return new Promise<Response>(resolve => { releaseUpload = resolve; });
    }
    return response({ files: { [filename]: { content: JSON.stringify(db()) } } });
  }) as typeof fetch;
  const local = { ...db(), classes: [{ id: 'new-class', name: '新班', level: 'BF1', teacherName: 'Ann', updatedAt: 10 }] };
  const pending = pushDataToGistWithSmartMerge('Bearer test-token', gist, local, filename, false, value => updates.push(value));
  await uploading;
  assert.ok(updates.some(value => value.phase === 'merge'));
  assert.equal(updates.at(-1)?.phase, 'upload');
  assert.equal(updates.some(value => value.phase === 'complete'), false);
  releaseUpload(response({ html_url: 'https://example.test/gist' }));
  assert.equal((await pending).success, true);
  assert.equal(updates.at(-1)?.phase, 'complete');
  assert.equal(new Set(updates.map(value => value.startedAt)).size, 1);
});

test('a failed history read reports the failure and never uploads a partial merge', async () => {
  const updates: GistSyncProgress[] = [];
  let patches = 0;
  globalThis.fetch = (async (url: any, init: RequestInit = {}) => {
    if (init.method === 'PATCH') { patches++; return response({}); }
    return String(url).startsWith('https://api.github.com/') ? response({ files: {
      [filename]: { content: JSON.stringify(db()) },
      [filename + '.changes.broken.json']: { truncated: true, raw_url: 'https://example.test/broken' }
    } }) : response({}, 503);
  }) as typeof fetch;
  const result = await pushDataToGistWithSmartMerge('test-token', gist, db(), filename, false, value => updates.push(value));
  assert.equal(result.success, false);
  assert.equal(patches, 0);
  assert.match(result.message, /停止上传/);
  assert.equal(updates.at(-1)?.phase, 'error');
});

test('rate limiting is distinguished from invalid write credentials', async () => {
  globalThis.fetch = (async (_url: any, init: RequestInit = {}) => init.method === 'PATCH'
    ? response({ message: 'secondary rate limit' }, 403)
    : response({ files: { [filename]: { content: JSON.stringify(db()) } } })) as typeof fetch;
  const result = await pushDataToGistWithSmartMerge('test-token', gist, { ...db(), classes: [{ id: 'new', name: '班级', updatedAt: 10 }] });
  assert.equal(result.success, false);
  assert.match(result.message, /频次受限/);
});
