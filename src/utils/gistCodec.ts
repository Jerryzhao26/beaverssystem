// Keep large snapshots inside the Gist JSON API's per-file content limit so
// readers do not have to reach the separate raw-file host.
const FORMAT = 'beavers-gzip-base64-v1';
const COMPRESS_AT = 128 * 1024;
const MAX_STORED_BYTES = 900 * 1024;

export async function encodeGistData(data: unknown): Promise<string> {
  const plain = JSON.stringify(data);
  const bytes = new TextEncoder().encode(plain);
  if (bytes.length < COMPRESS_AT) return plain;
  if (typeof CompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持云端数据压缩，请更新 Chrome、Edge 或 Safari 后同步。本地数据仍保留。');
  }
  const compressed = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
  const buffer = new Uint8Array(compressed);
  let binary = '';
  for (let i = 0; i < buffer.length; i += 8192) binary += String.fromCharCode(...buffer.subarray(i, i + 8192));
  const encoded = JSON.stringify({ format: FORMAT, payload: btoa(binary) });
  if (encoded.length > MAX_STORED_BYTES) {
    throw new Error('压缩后的云端数据仍超过安全大小，已停止上传以避免再次依赖大文件下载。本地数据仍保留，请导出备份后处理。');
  }
  return encoded.length < bytes.length ? encoded : plain;
}

export async function decodeGistData(content: string): Promise<any> {
  const parsed = JSON.parse(content);
  if (parsed?.format !== FORMAT) return parsed; // Existing uncompressed backups remain readable.
  if (typeof parsed.payload !== 'string') throw new Error('云端压缩数据缺少有效内容，已停止同步。');
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('当前浏览器不支持云端数据解压，请更新 Chrome、Edge 或 Safari 后重试。');
  }
  const binary = atob(parsed.payload);
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
  const plain = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  return JSON.parse(plain);
}
