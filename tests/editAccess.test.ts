import test from 'node:test';
import assert from 'node:assert/strict';
import { guardEditing, verifyEditPassword, isEditAuthorized, lockEditing, requestEditAccess, cancelEditRequest, isEditActionLabel } from '../src/utils/editAccess';

test('BEAVERS unlocks edits while cancel, wrong passwords and relocking block writes', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  let writes = 0;
  const actions = guardEditing({ addClass: () => ++writes, manualSaveAndPushToCloud: () => ++writes, importDataFromJson: () => ++writes, exportDataToJson: () => 'backup' });
  try {
    lockEditing();
    assert.equal(actions.exportDataToJson(), 'backup');
    assert.throws(() => actions.addClass());
    assert.equal(verifyEditPassword('wrong'), false);
    assert.throws(() => actions.manualSaveAndPushToCloud());
    assert.equal(writes, 0);
    assert.equal(verifyEditPassword('BEAVERS'), true);
    assert.equal(isEditAuthorized(), true);
    assert.equal(actions.addClass(), 1);
    assert.equal(actions.manualSaveAndPushToCloud(), 2);
    lockEditing();
    assert.throws(() => actions.importDataFromJson());
    assert.equal(writes, 2);
  } finally {
    lockEditing();
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else delete (globalThis as any).window;
  }
});


test('a requested action resumes once after password verification and is discarded on cancel', async () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
  let called = 0;
  try {
    lockEditing();
    assert.equal(requestEditAccess(() => called++), false);
    assert.equal(verifyEditPassword('wrong'), false);
    assert.equal(called, 0);
    verifyEditPassword('BEAVERS');
    await Promise.resolve();
    assert.equal(called, 1);
    lockEditing();
    requestEditAccess(() => called++);
    cancelEditRequest();
    verifyEditPassword('BEAVERS');
    await Promise.resolve();
    assert.equal(called, 1);
  } finally {
    lockEditing();
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else delete (globalThis as any).window;
  }
});


test('pulling and read-only actions work while locked without requesting a password', () => {
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const events = new EventTarget();
  let prompts = 0, reads = 0, writes = 0;
  events.addEventListener('beavers-school-request-edit', () => prompts++);
  Object.defineProperty(globalThis, 'window', { configurable: true, value: events });
  const actions = guardEditing({
    pullFromGist: () => ++reads, purePullFromGist: () => ++reads,
    manualRefreshFromCloud: () => ++reads, exportDataToJson: () => 'backup',
    updateScoreRecord: () => ++writes, updateClass: () => ++writes,
    pushToGist: () => ++writes, syncAndMergeGist: () => ++writes
  });
  try {
    lockEditing();
    assert.equal(actions.pullFromGist(), 1);
    assert.equal(actions.purePullFromGist(), 2);
    assert.equal(actions.manualRefreshFromCloud(), 3);
    assert.equal(actions.exportDataToJson(), 'backup');
    assert.equal(prompts, 0);
    assert.equal(isEditAuthorized(), false);
    for (const write of [actions.updateScoreRecord, actions.updateClass, actions.pushToGist, actions.syncAndMergeGist]) assert.throws(write);
    assert.equal(writes, 0);
    assert.equal(prompts, 4);
    verifyEditPassword('BEAVERS');
    assert.equal(actions.updateScoreRecord(), 1);
  } finally {
    lockEditing();
    if (previous) Object.defineProperty(globalThis, 'window', previous);
    else delete (globalThis as any).window;
  }
});

test('closing a pull notification and browsing do not match editing actions', () => {
  for (const label of ['确认并关闭', '确认关闭', '关闭', '查看花名册', '查看成绩台账', '课表与进度', '成绩录入', '拉取数据 (Pull)', '导出完整 JSON 备份']) {
    assert.equal(isEditActionLabel(label), false, label);
  }
  for (const label of ['确认删除', '确认保存', '新增班级', '修改成绩', '同步合并', '上传课表', '导入备份', '批量转班']) {
    assert.equal(isEditActionLabel(label), true, label);
  }
});
