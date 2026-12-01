import { requestEditAccess } from '../utils/editAccess';
import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { readScheduleBackup, saveScheduleBackup, SCHEDULING_EVENT } from '../utils/scheduling';

export interface LessonSelection {
  classId: string;
  scheduleId: string;
  lessonId: string;
  date: string;
  textbook: string;
  unit: string;
  lessonCode: string;
}

export function SchedulingView({ onEnterScores }: { onEnterScores: (lesson: LessonSelection) => void }) {
  const { classes, addClass, scoreRecords } = useApp();
  const [backup, setBackup] = useState<any>(readScheduleBackup);
  const [scheduleId, setScheduleId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    const refresh = () => setBackup(readScheduleBackup());
    window.addEventListener(SCHEDULING_EVENT, refresh);
    return () => window.removeEventListener(SCHEDULING_EVENT, refresh);
  }, []);
  const schedules = backup?.schedules || [];
  const schedule = schedules.find((s: any) => s.id === scheduleId);
  const lesson = schedule?.lessons.find((l: any) => l.id === lessonId);
  const classId = schedule?.scoreClassId || '';
  const linkedClass = classes.find(c => c.id === classId);
  const updateLink = (id: string) => {
    if (!requestEditAccess()) return;
    saveScheduleBackup({ ...backup, schedules: schedules.map((s: any) => s.id === scheduleId ? { ...s, scoreClassId: id } : s) });
    window.dispatchEvent(new CustomEvent(SCHEDULING_EVENT, { detail: { remote: true } }));
  };
  const createClass = () => {
    if (!schedule) return;
    try {
    const cls = addClass({ name: schedule.className, level: lesson?.textbook || schedule.textbook || '', teacherName: schedule.teacher || '' });
    updateLink(cls.id);
    setMessage('班级已建立，请在班级与设置中导入或添加学员。');
    } catch (error) { setMessage(error instanceof Error ? error.message : '创建班级失败'); }
  };
  const importBackup = async (file?: File) => {
    if (!file || !requestEditAccess()) return;
    try {
      const data = JSON.parse(await file.text());
      saveScheduleBackup(data);
      // Notify the active engine to reload from the imported shared database.
      window.dispatchEvent(new CustomEvent(SCHEDULING_EVENT, { detail: { remote: true } }));
      setMessage(`已导入 ${data.schedules.length} 个班级课表。请关联到成绩系统班级。`);
    } catch (error) { setMessage(error instanceof Error ? error.message : '课表导入失败'); }
  };
  return <section className="space-y-4">
    <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-lg">课表与成绩</h2>
        <label className="cursor-pointer rounded-lg bg-indigo-50 text-indigo-700 px-3 py-2 text-sm font-semibold">
          导入旧课表备份
          <input className="hidden" type="file" accept=".json" onChange={e => { void importBackup(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      {message && <p role="status" className="text-sm text-indigo-700">{message}</p>}
      <div className="flex flex-wrap gap-3">
        <label className="text-sm">课表班级<select className="block border rounded-lg p-2" value={scheduleId} onChange={e => { setScheduleId(e.target.value); setLessonId(''); }}><option value="">选择班级课表</option>{schedules.map((s: any) => <option key={s.id} value={s.id}>{s.className}</option>)}</select></label>
        {schedule && <>
          <label className="text-sm">关联成绩班级<select className="block border rounded-lg p-2" value={linkedClass?.id || ''} onChange={e => updateLink(e.target.value)}><option value="">请确认对应班级</option>{classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          {!linkedClass && <button className="text-sm underline text-indigo-700" onClick={createClass}>按此课表建立成绩班级</button>}
          <label className="text-sm">课次<select className="block border rounded-lg p-2 max-w-md" value={lessonId} onChange={e => setLessonId(e.target.value)}><option value="">选择课次</option>{schedule.lessons.map((l: any) => <option key={l.id} value={l.id}>{l.date} · {l.textbook || schedule.textbook} · {l.lessonCode}</option>)}</select></label>
        </>}
      </div>
      {lesson && linkedClass && <div className="flex items-center gap-4 text-sm">
        <button className="bg-indigo-600 text-white px-4 py-2 rounded-lg" onClick={() => onEnterScores({ classId, scheduleId, lessonId, date: lesson.date, textbook: lesson.textbook || schedule.textbook || '', unit: `U${lesson.unit}`, lessonCode: lesson.lessonCode })}>录入本节成绩</button>
        <span>本课已保存 {scoreRecords.filter(r => r.scheduleId === scheduleId && r.lessonId === lessonId).length} 条成绩</span>
      </div>}
    </div>
    <iframe title="排课与课程进度" src={`${(import.meta as any).env.BASE_URL}scheduling/index.html`} className="w-full min-h-[900px] border-0 rounded-xl bg-white" />
  </section>;
}
