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

const writeMethods = new Set([
  'updateGistConfig', 'pushToGist', 'purePullFromGist', 'syncAndMergeGist',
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
