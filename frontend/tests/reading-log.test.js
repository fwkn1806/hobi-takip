import test from 'node:test';
import assert from 'node:assert/strict';
import { addReading, calendar, habits, isLog, levelOf, mergeLog, readBetween, readLogs, setDay, shiftDay } from '../src/reading-log.js';
import { fromDoc, normalizeItem, toDoc } from '../src/model.js';

test('okunan bölümler güne yazılır ve geri okunur', () => {
  const one = addReading([], 3, '2026-01-01');
  assert.equal(one.id, 'okuma-2026');
  assert.ok(isLog(one));
  const two = addReading([one], 12, '2026-01-03');
  assert.equal(two.note, '3,,12');
  assert.equal(two.createdAt, one.createdAt);
  assert.deepEqual([...readLogs([two])], [['2026-01-01', 3], ['2026-01-03', 12]]);
  assert.equal(addReading([two], -12, '2026-01-03').note, '3');
  assert.equal(addReading([two], -1, '2026-01-02'), null, 'boş günden eksilmez');
  assert.equal(setDay([two], '2026-01-01', 5000).note, '999,,12');
});

test('yılın son günü ve artık yıl doğru yere yazılır, dolu yıl nota sığar', () => {
  assert.deepEqual([...readLogs([addReading([], 2, '2028-12-31')])], [['2028-12-31', 2]]);
  assert.deepEqual([...readLogs([addReading([], 2, '2028-02-29')])], [['2028-02-29', 2]]);
  let log = [];
  for (let d = '2028-01-01'; d < '2029'; d = shiftDay(d, 1)) log = [setDay(log, d, 999)];
  assert.equal(readLogs(log).size, 366);
  assert.ok(log[0].note.length <= 2000);
});

test('günlük veritabanından aynı biçimde döner, yedekte kaybolmaz', () => {
  const log = addReading([], 4, '2026-12-29');
  const { id, ...doc } = { ...toDoc(log), id: log.id };
  assert.deepEqual(fromDoc(doc, id), log);
  assert.deepEqual(normalizeItem(JSON.parse(JSON.stringify(log))), log);
  assert.ok(!isLog({ id: 'okuma-2026-x' }));
});

test('yedekteki günlük eldekinin üstüne yazılmaz', () => {
  const now = setDay([setDay([], '2026-05-01', 9)], '2026-05-02', 1);
  const old = setDay([setDay([], '2026-05-01', 2)], '2026-05-03', 6);
  assert.deepEqual([...readLogs([mergeLog([now], old)])], [['2026-05-01', 9], ['2026-05-02', 1], ['2026-05-03', 6]]);
  assert.deepEqual([...readLogs([mergeLog([], old)])], [['2026-05-01', 2], ['2026-05-03', 6]]);
});

test('formdaki büyük sıçrama okuma sayılmaz', () => {
  const at = (progress, status = 'active') => ({ progress, status });
  assert.deepEqual([[at(10), at(15)], [at(15), at(12)], [at(10), at(419)], [at(null), at(30)], [at(5), at(null)], [at(5), at(9, 'planned')]].map(([a, b]) => readBetween(a, b)), [5, -3, 0, 0, 0, 0]);
  assert.equal(readBetween(undefined, at(4)), 0);
});

test('takvim pazartesiden başlar, gelecek günler boş kalır', () => {
  const weeks = calendar(new Map([['2026-12-28', 7]]), 3, '2026-12-29'); // salı
  assert.equal(weeks.length, 3);
  assert.deepEqual(weeks[2].slice(0, 3), [{ day: '2026-12-28', n: 7 }, { day: '2026-12-29', n: 0 }, null]);
  assert.equal(weeks[0][0].day, '2026-12-14');
});

test('üst üste okunan günler sayılır; bugün okunmadıysa seri sürer', () => {
  const days = new Map([['2026-12-20', 1], ['2026-12-21', 1], ['2026-12-22', 2], ['2026-12-27', 3], ['2026-12-28', 4]]);
  assert.deepEqual(habits(days, '2026-12-29'), { today: 0, week: 7, streak: 2, best: 3 });
  assert.equal(habits(days, '2026-12-31').streak, 0);
  assert.deepEqual([0, 1, 2, 3, 5, 6, 10, 11].map(levelOf), [0, 1, 1, 2, 2, 3, 3, 4]);
});
