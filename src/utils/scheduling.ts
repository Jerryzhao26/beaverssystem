import { isEditAuthorized, verifyEditPassword, lockEditing, subscribeEditAccess } from './editAccess';
import { persistItem } from './storage';

export const SCHEDULING_KEY = 'beavers_school_scheduling_v1';
export const SCHEDULING_EVENT = 'beavers-school-scheduling';
export const SECTIONS = ['schedules', 'templates', 'levels', 'holidays', 'teachers', 'customTextbooks'] as const;
export type Section = typeof SECTIONS[number];
export interface SchoolEntity {
  id: string;
  value: any;
  modifiedAt: number;
  deleted?: boolean;
}
export type SchedulingData = Partial<Record<Section, SchoolEntity[]>>;

export function validateScheduleBackup(data: any): void {
  for (const section of SECTIONS) {
    if (!Array.isArray(data?.[section])) throw new Error(`课表备份缺少 ${section} 数组`);
    const ids = new Set<string>();
    for (const value of data[section]) {
      const id = section === 'customTextbooks' ? value : value?.id;
      if (typeof id !== 'string' || !id.trim() || ids.has(id)) throw new Error(`${section} 中的标识缺失或重复`);
      ids.add(id);
      if (section === 'schedules' && (!Array.isArray(value.lessons) || !Array.isArray(value.slots))) throw new Error('课表课次或时间段无效');
      if (section === 'templates' && !Array.isArray(value.units)) throw new Error('课程模板缺少单元');
    }
  }
}

function read(): SchedulingData {
  try { return JSON.parse(localStorage.getItem(SCHEDULING_KEY) || '{}'); }
  catch { return {}; }
}
export function mergeScheduling(a: SchedulingData = {}, b: SchedulingData = {}): SchedulingData {
  const result: SchedulingData = {};
  for (const section of SECTIONS) {
    if (!a[section] && !b[section]) continue;
    const records = new Map<string, SchoolEntity>();
    for (const entry of [...(a[section] || []), ...(b[section] || [])]) {
      const previous = records.get(entry.id);
      // A deterministic tie break keeps simultaneous imports convergent.
      if (!previous || entry.modifiedAt > previous.modifiedAt ||
        (entry.modifiedAt === previous.modifiedAt && JSON.stringify(entry) > JSON.stringify(previous))) records.set(entry.id, entry);
    }
    result[section] = [...records.values()].sort((x, y) => x.id.localeCompare(y.id));
  }
  return result;
}
export function applyScheduling(incoming: SchedulingData, remote = false): void {
  const before = read();
  const next = mergeScheduling(before, incoming);
  if (JSON.stringify(before) === JSON.stringify(next)) return;
  persistItem(SCHEDULING_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent(SCHEDULING_EVENT, { detail: { remote } }));
}
export function getScheduling(): SchedulingData { return read(); }
export function readScheduleBackup(): any | null {
  const state = read();
  if (!SECTIONS.every(section => state[section])) return null;
  return Object.fromEntries(SECTIONS.map(section => [section, state[section]!.filter(x => !x.deleted).map(x => x.value)]));
}
export function saveScheduleBackup(backup: any): void {
  backup = { ...backup, customTextbooks: Array.isArray(backup?.customTextbooks) ? [...new Set(backup.customTextbooks)] : backup?.customTextbooks };
  validateScheduleBackup(backup);
  const before = read();
  const next: SchedulingData = {};
  const now = Date.now();
  for (const section of SECTIONS) {
    const old = new Map((before[section] || []).map(x => [x.id, x]));
    const entries = backup[section].map((value: any): SchoolEntity => {
      const id = section === 'customTextbooks' ? value : value.id;
      const previous = old.get(id);
      old.delete(id);
      return previous && !previous.deleted && JSON.stringify(previous.value) === JSON.stringify(value)
        ? previous : { id, value, modifiedAt: Math.max(now, (previous?.modifiedAt || 0) + 1) };
    });
    next[section] = [...entries, ...[...old.values()].map(x => x.deleted ? x : { ...x, deleted: true, modifiedAt: Math.max(now, x.modifiedAt + 1) })];
  }
  applyScheduling(next);
}

// The scheduling page is served under the same new site, so it can share the
// existing scheduling engine while using this database and the common Gist sync.
if (typeof window !== 'undefined') (window as any).BeaversSchoolScheduling = { readBackup: readScheduleBackup, saveBackup: saveScheduleBackup, isAuthorized: isEditAuthorized, verify: verifyEditPassword, lock: lockEditing, subscribe: subscribeEditAccess };
