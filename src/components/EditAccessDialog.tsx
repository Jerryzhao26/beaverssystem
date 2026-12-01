import React, { useEffect, useState } from 'react';
import { EDIT_REQUEST_EVENT, cancelEditRequest, verifyEditPassword } from '../utils/editAccess';

export function EditAccessDialog() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    const show = () => { setPassword(''); setError(''); setOpen(true); };
    window.addEventListener(EDIT_REQUEST_EVENT, show);
    return () => window.removeEventListener(EDIT_REQUEST_EVENT, show);
  }, []);
  if (!open) return null;
  return <div data-edit-auth role="dialog" aria-modal="true" aria-labelledby="edit-access-title" className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60">
    <form className="w-full max-w-sm bg-white rounded-2xl p-6 space-y-4 shadow-xl" onSubmit={event => {
      event.preventDefault();
      if (!verifyEditPassword(password)) { setError('密码不正确，请重新输入。'); return; }
      setPassword(''); setOpen(false);
    }}>
      <h2 id="edit-access-title" className="text-lg font-bold">解锁编辑</h2>
      <p className="text-sm text-slate-600">输入编辑密码后，可修改和上传课表、班级与成绩。</p>
      <label className="block text-sm font-medium">编辑密码<input autoFocus type="password" autoComplete="off" value={password} onChange={event => setPassword(event.target.value)} className="mt-2 block w-full p-2 border rounded-lg" /></label>
      {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" className="px-4 py-2 rounded-lg border" onClick={() => { cancelEditRequest(); setOpen(false); setPassword(''); }}>取消</button>
        <button type="submit" className="px-4 py-2 rounded-lg bg-indigo-600 text-white">验证并解锁</button>
      </div>
    </form>
  </div>;
}
