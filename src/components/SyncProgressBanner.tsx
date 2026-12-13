import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';

export function SyncProgressBanner() {
  const { gistSyncProgress: progress } = useApp();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!progress || progress.finishedAt) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [progress?.startedAt, progress?.finishedAt]);
  if (!progress) return null;
  const elapsed = Math.max(0, Math.floor(((progress.finishedAt || now) - progress.startedAt) / 1000));
  const labels = { metadata: '连接云端', files: '读取云端', merge: '合并数据', upload: '上传并等待云端确认', complete: '同步完成', error: '同步未完成' };
  const failed = progress.phase === 'error';
  const running = !progress.finishedAt;
  return <section className={`mx-4 sm:mx-6 mt-3 p-3 rounded-xl border text-sm ${failed ? 'bg-rose-50 border-rose-200 text-rose-900' : 'bg-indigo-50 border-indigo-200 text-indigo-950'}`}>
    <div className="flex flex-wrap justify-between gap-2">
      <strong role="status">{labels[progress.phase]}</strong>
      <span className="text-xs">{running ? '已耗时' : '本次耗时'} {elapsed} 秒</span>
    </div>
    <p className="mt-1 text-xs break-words">{progress.message}</p>
    {running && <progress aria-label="云端文件读取进度" className="mt-2 w-full h-2" max={progress.totalFiles || 1} value={progress.phase === 'files' ? progress.completedFiles : undefined} />}
    {running && elapsed >= 15 && <p className="mt-1 text-xs">正在等待网络或云端响应，请勿重复点击同步。单次网络请求超过 25 秒会给出提示。</p>}
    {failed && <p className="mt-1 text-xs">请先保留当前页面，并导出完整 JSON 备份。上传超时不代表云端一定没有收到，请先拉取核对。</p>}
  </section>;
}
