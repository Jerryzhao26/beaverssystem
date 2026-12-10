// This is a browser editing lock. A shared Gist token remains a bearer credential.
let authorized = false;
let pendingAction: (() => void) | undefined;
export const EDIT_REQUEST_EVENT = 'beavers-school-request-edit';
const listeners = new Set<() => void>();
export const isEditAuthorized = () => authorized;
export const subscribeEditAccess = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
export function verifyEditPassword(password: string): boolean {
  if (password.trim().toUpperCase() !== 'BEAVERS') return false;
  authorized = true;
  listeners.forEach(listener => listener());
  const resume = pendingAction;
  pendingAction = undefined;
  if (resume) queueMicrotask(resume);
  return true;
}
export function lockEditing(): void {
  authorized = false;
  pendingAction = undefined;
  listeners.forEach(listener => listener());
}
export function cancelEditRequest(): void { pendingAction = undefined; }
export function requestEditAccess(afterUnlock?: () => void): boolean {
  if (authorized) return true;
  pendingAction = afterUnlock;
  window.dispatchEvent(new Event(EDIT_REQUEST_EVENT));
  return false;
}

// Confirmation alone can dismiss read-only UI, such as the pull result dialog.
// Write confirmations still match their operation (for example 确认删除).
export function isEditActionLabel(label: string): boolean {
  return /保存|上传|同步合并|创建|新增|新建|建立|添加|修改|编辑|删除|清空|重置|恢复|导入|转班|停学|复学|结业|一键应用/.test(label.replace(/\s+/g, ''));
}

const writeMethods = new Set([
  'updateGistConfig', 'pushToGist', 'syncAndMergeGist',
  'manualSaveAndPushToCloud', 'createAndLinkGist', 'addScoreBatch', 'addScoreBatchAndSync',
  'updateScoreRecord', 'deleteScoreRecord', 'deleteScoreBatch', 'addClass', 'addClassAndSync',
  'batchAddClasses', 'commitJointRoster', 'updateClass', 'updateClassAndSync', 'deleteClass',
  'addStudent', 'addStudentAndSync', 'updateStudent', 'updateStudentAndSync',
  'batchUpdateStudentsLevelAndSync', 'deleteStudent', 'batchAddStudents', 'batchDeleteStudents',
  'transferStudent', 'batchTransferStudents', 'suspendStudent', 'restoreStudent',
  'batchSuspendStudents', 'batchRestoreStudents', 'addLevel', 'deleteLevel', 'addUnit',
  'deleteUnit', 'addTeacher', 'deleteTeacher', 'addWeakPointTag', 'deleteWeakPointTag',
  'deleteWeakPointCategory', 'clearStudentsAndClasses', 'resetToDemoData', 'importDataFromJson'
]);
export function guardEditing<T extends object>(context: T): T {
  return Object.fromEntries(Object.entries(context).map(([key, value]) => {
    if (!writeMethods.has(key) || typeof value !== 'function') return [key, value];
    return [key, (...args: unknown[]) => {
      if (!requestEditAccess()) throw new Error('请先解锁编辑权限');
      return value(...args);
    }];
  })) as T;
}
