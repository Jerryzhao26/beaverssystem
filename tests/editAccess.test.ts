import test from 'node:test';
import assert from 'node:assert/strict';
import { guardEditing, verifyEditPassword, isEditAuthorized, lockEditing, requestEditAccess, cancelEditRequest } from '../src/utils/editAccess';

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
