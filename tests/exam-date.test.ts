import test from 'node:test';
import assert from 'node:assert/strict';
import { getDraftExamDate, emptyEntryRow, sameExam, prepareScoreBatch } from '../src/utils/scoreEntry';
import type { Student, ScoreRecord } from '../src/types';

const student: Student = { id: 'student', name: '测试学员', gender: 'female', studentNo: '001', classId: 'class', currentLevel: 'E1', enrolledDate: '2026-01-01' };

test('a cleared batch from the 3rd uses the 31st for a new recording session', () => {
  const draft = { examDate: '2026-01-03', rows: [emptyEntryRow(student)] };
  assert.equal(getDraftExamDate(draft, '2026-01-31'), '2026-01-31');
  assert.equal(getDraftExamDate(null, '2026-01-31'), '2026-01-31');
});

test('unfinished marks and absences retain their deliberately chosen original exam date', () => {
  assert.equal(getDraftExamDate({ examDate: '2026-01-03', rows: [{ ...emptyEntryRow(student), score: '0' }] }, '2026-01-31'), '2026-01-03');
  assert.equal(getDraftExamDate({ examDate: '2026-01-03', rows: [{ ...emptyEntryRow(student), attendance: 'absent' }] }, '2026-01-31'), '2026-01-03');
});

test('U3 on the 31st adds a new record after U1 and U2 on the 3rd', () => {
  const base: ScoreRecord = { id: 'first', classId: 'class', className: '测试班', studentId: student.id, studentName: student.name, teacherName: 'Doris', examCategory: 'institutional', level: 'E1', unit: 'U1', examTitle: 'E1U1', examDate: '2026-01-03', maxScore: 100, score: 80, attendance: 'present', weakPoints: [], recordedAt: '2026-01-03T00:00:00.000Z' };
  const current = [base, { ...base, id: 'second', unit: 'U2' }];
  const third = { ...base, unit: 'U3', examDate: '2026-01-31', score: 90 };
  assert.equal(sameExam(current[0], third), false);
  assert.equal(sameExam(current[1], third), false);
  const added = prepareScoreBatch([third], current);
  assert.equal(added.length, 1);
  assert.equal(added[0].examDate, '2026-01-31');
  assert.ok(current.every(record => record.id !== added[0].id));
  assert.equal(current[0].examDate, '2026-01-03');
});
