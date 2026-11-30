import assert from 'node:assert/strict';
import { equivGroupOf } from '../lib/data/equivalents.ts';

const snap = {
  source: 'hansung-info-equivalents',
  generatedAt: '2026-11-01T00:00:00Z',
  groupCount: 2,
  rowCount: 4,
  groups: {
    g1: {
      name: '자료구조 그룹',
      courses: [
        { code: 'A100', name: '자료구조' },
        { code: 'B200', name: '자료구조및실습' },
      ],
    },
    g2: {
      name: '알고리즘 그룹',
      courses: [
        { code: 'C300', name: '알고리즘' },
        { code: 'D400', name: '알고리즘설계', note: '개편' },
      ],
    },
  },
};

// 코드로 그룹을 찾는다
{
  const r = equivGroupOf(snap, 'A100');
  assert.ok(r);
  assert.equal(r.id, 'g1');
  assert.equal(r.group.courses.length, 2);
}
// 같은 그룹의 다른 코드도 같은 그룹
{
  const r = equivGroupOf(snap, 'B200');
  assert.equal(r.id, 'g1');
}
// 그룹 분리 — 이름이 비슷해도 다른 그룹이면 다른 결과
{
  const r = equivGroupOf(snap, 'C300');
  assert.equal(r.id, 'g2');
  assert.notEqual(r.id, equivGroupOf(snap, 'A100').id);
}
// 없는 코드는 null
assert.equal(equivGroupOf(snap, 'Z999'), null);
assert.equal(equivGroupOf(snap, ''), null);
// 빈 스냅샷
assert.equal(equivGroupOf({ ...snap, groups: {} }, 'A100'), null);

console.log('equivalents: pass');
