export const GIST_REQUEST_TIMEOUT_MS = 25_000;

// Bound the complete response, including reading its body. Never retry a write
// automatically: after a timeout the server may already have accepted it.
export async function readGistResponse<T>(
  url: string, init: RequestInit, stage: string,
  consume: (response: Response) => Promise<T>, timeoutMs = GIST_REQUEST_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const uncertainWrite = init.method === 'PATCH' || init.method === 'POST';
      reject(new Error(`${stage}超过 ${Math.ceil(timeoutMs / 1000)} 秒未响应。${uncertainWrite
        ? '云端是否已收到尚不能确认，请先拉取核对再重试同步。'
        : '请检查网络连接后重试。'}本地数据仍保留。`));
      controller.abort();
    }, timeoutMs);
  });
  try {
    return await Promise.race([fetch(url, { ...init, signal: controller.signal }).then(consume), timeout]);
  } finally { if (timer !== undefined) clearTimeout(timer); }
}

export const requestGistJson = (url: string, init: RequestInit, stage: string) =>
  readGistResponse(url, init, stage, async response => {
    const text = await response.text();
    let data: any;
    try { data = JSON.parse(text); }
    catch {
      if (response.ok) throw new Error(`${stage}返回的数据不是有效 JSON，已停止同步。`);
      data = { message: `HTTP ${response.status}: ${response.statusText}` };
    }
    return { response, data };
  });

export const requestGistText = (url: string, stage: string) =>
  readGistResponse(url, { method: 'GET' }, stage, async response => {
    if (!response.ok) throw new Error(`${stage}失败 (HTTP ${response.status})`);
    return response.text();
  });
