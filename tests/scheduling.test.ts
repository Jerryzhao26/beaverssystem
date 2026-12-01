import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeScheduling, validateScheduleBackup } from '../src/utils/scheduling';
import { mergeDatasets, databaseEquals } from '../src/utils/gistSync';

test('different teachers keep independent class schedule changes and deletions', () => {
  const a = { schedules: [{ id: 'a', value: { id: 'a', className: 'A' }, modifiedAt: 2 }] };
  const b = { schedules: [{ id: 'b', value: { id: 'b', className: 'B' }, modifiedAt: 3 }] };
  assert.equal(mergeScheduling(a, b).schedules?.length, 2);
  assert.deepEqual(mergeScheduling(a, b), mergeScheduling(b, a));
  const removed = { schedules: [{ ...a.schedules[0], modifiedAt: 4, deleted: true }] };
  assert.equal(mergeScheduling(a, removed).schedules?.[0].deleted, true);
});

test('Gist merge and whole database comparison retain scheduling data', () => {
  const scheduling = { schedules: [{ id: 'a', value: { id: 'a', scoreClassId: 'score-class' }, modifiedAt: 1 }] };
  const combined = mergeDatasets({ scheduling, classes: [], students: [], scoreRecords: [] }, { scoreRecords: [] }).merged;
  assert.deepEqual(combined.scheduling, scheduling);
  assert.equal(databaseEquals(combined, { ...combined, scheduling: {} }), false);
  assert.equal(mergeDatasets(combined, combined).merged.scheduling.schedules[0].value.scoreClassId, 'score-class');
});

test('invalid legacy backup fails before data writes', () => {
  assert.throws(() => validateScheduleBackup({ schedules: [] }));
  assert.throws(() => validateScheduleBackup({ schedules: [{ id: 'a', lessons: null }], templates: [], teachers: [], levels: [], holidays: [], customTextbooks: [] }));
  assert.doesNotThrow(() => validateScheduleBackup({ schedules: [], templates: [], teachers: [], levels: [], holidays: [], customTextbooks: [] }));
});

test('different lessons on the same date are different assessments', async () => {
  const { sameExam } = await import('../src/utils/scoreEntry');
  const exam = { studentId: 's', classId: 'c', examDate: '2026-12-01', level: 'Next Move', unit: 'U5', scheduleId: 'schedule', lessonId: 'U5L5' };
  assert.equal(sameExam(exam, { ...exam, lessonId: 'U5L6' }), false);
  assert.equal(sameExam(exam, { ...exam }), true);
});
