import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  semesterStartTs,
  roomLabel,
  deliveryLabel,
  placeLabel,
  yearLabel,
  slotsLabel,
  sourceDurationLabel,
  catGroup,
  catMatch,
  slotDayBandMatch,
  deptMatches,
  deptPoolOf,
} from '../lib/data/catalog.ts';

const catalog = JSON.parse(
  readFileSync(new URL('../lib/data/catalog-2026-2.json', import.meta.url)),
);
const sections = catalog.sections;

test('catalog carries provenance metadata and full section set', () => {
  assert.equal(catalog.semester, '2026-2');
  assert.match(catalog.source, /종합정보시스템/);
  assert.ok(catalog.generatedAt);
  assert.ok(sections.length >= 850, `expected >=850 sections, got ${sections.length}`);
});

test('every section id is unique and fields are well-formed', () => {
  const ids = new Set();
  for (const s of sections) {
    assert.ok(s.id && !ids.has(s.id), `duplicate id ${s.id}`);
    ids.add(s.id);
    assert.ok(s.name && s.dept && s.category, s.id);
    assert.ok(Number.isInteger(s.credits) && s.credits >= 0, s.id);
    assert.ok(typeof s.cross === 'boolean' && typeof s.online === 'boolean');
  }
});

test('slots are within Mon-Sun 00:00-24:00 or section is marked untimed', () => {
  for (const s of sections) {
    if (!s.slots.length) {
      assert.ok(s.untimed, `${s.id} has no slots but no untimed flag`);
      continue;
    }
    for (const sl of s.slots) {
      assert.ok(sl.d >= 0 && sl.d <= 6, `${s.id} bad day ${sl.d}`);
      assert.ok(sl.s >= 0 && sl.e <= 1440 && sl.s < sl.e, `${s.id} bad time`);
    }
  }
});

test('no personal/student data leaked into the public catalog', () => {
  const raw = readFileSync(
    new URL('../lib/data/catalog-2026-2.json', import.meta.url),
    'utf8',
  );
  assert.ok(!/password|passwd|학번.*\d{7,}|cookie|token/i.test(raw));
});

test('semesterStartTs maps YYYY-1→3/1, YYYY-2→9/1, unknown→null', () => {
  assert.equal(semesterStartTs('2026-1'), Date.parse('2026-03-01T00:00:00+09:00'));
  assert.equal(semesterStartTs('2026-2'), Date.parse('2026-09-01T00:00:00+09:00'));
  assert.equal(semesterStartTs('2025-2'), Date.parse('2025-09-01T00:00:00+09:00'));
  assert.equal(semesterStartTs('garbage'), null);
  assert.equal(semesterStartTs('2026-3'), null);
});

test('room/delivery/place labels separate online from room text', () => {
  const online = { room: '온라인강좌 미래관B107', online: true };
  const offline = { room: '미래관B107', online: false };
  const noRoom = { room: '', online: true };
  assert.equal(roomLabel(online), '미래관B107');
  assert.equal(deliveryLabel(online), '온라인');
  assert.equal(deliveryLabel(offline), '대면');
  assert.equal(placeLabel(online), '온라인 · 미래관B107');
  assert.equal(placeLabel(noRoom), '온라인');
  assert.equal(placeLabel(offline), '미래관B107');
  assert.equal(placeLabel({ room: '', online: false }), '강의실 미정');
});

test('학년, 원자료 시간 표기, 강의실을 구분한다', () => {
  const s = { room: '온라인강좌 1.5시간 공학관407', online: true, slots: [{ d: 2, s: 810, e: 885 }] };
  assert.equal(yearLabel('전학년'), '전학년');
  assert.equal(yearLabel('2'), '2학년');
  assert.equal(yearLabel('3학년'), '3학년');
  assert.equal(yearLabel(''), '');
  assert.equal(roomLabel(s), '공학관407');
  assert.equal(sourceDurationLabel(s), '1.5시간');
  assert.equal(slotsLabel(s), '수 13:30~14:45');
  assert.equal(roomLabel({ room: '온라인강좌 1.5시간', online: true }), '');
  assert.equal(sourceDurationLabel({ room: '온라인강좌', online: true }), '');
  assert.equal(slotsLabel({ online: false, slots: [] }), '시간 미정');
  assert.equal(roomLabel({ room: '온라인강좌 / 상상파크 AI실습실', online: true }), '상상파크 AI실습실');
});

test('catGroup은 넓은 카테고리 그룹으로 매핑한다', () => {
  assert.equal(catGroup({ category: '전필' }), '전필');
  assert.equal(catGroup({ category: '전선' }), '전선');
  assert.equal(catGroup({ category: 'MD전선' }), '전선');
  assert.equal(catGroup({ category: '전기' }), '전기');
  assert.equal(catGroup({ category: '교양' }), '교양·일반');
  assert.equal(catGroup({ category: '복전선' }), '교양·일반');
  assert.equal(catGroup({ category: '일선' }), '교양·일반');
});

test('catMatch는 전체 통과·기타는 그룹 밖·나머지는 그룹 일치', () => {
  const major = { category: '전필' };
  const liberal = { category: '교양' };
  const foundation = { category: '전기' };
  const doubleMajor = { category: '복전선' };
  assert.equal(catMatch(major, '전체'), true);
  assert.equal(catMatch(liberal, '전체'), true);
  assert.equal(catMatch(major, '전필'), true);
  assert.equal(catMatch(major, '전선'), false);
  assert.equal(catMatch(liberal, '교양·일반'), true);
  assert.equal(catMatch(major, '기타'), false);
  assert.equal(catMatch(liberal, '기타'), false);
  // 현재 의미론 문서화: catGroup이 전필/전선/전기/교양·일반 4종뿐이라
  // '기타' 필터에 걸리는 것은 사실상 '전기'(전공기초)뿐이다. 복전선 같은
  // 비주류 이수구분은 catGroup에서 교양·일반으로 묶여 기타에 걸리지 않는다.
  assert.equal(catMatch(foundation, '기타'), true);
  assert.equal(catMatch(doubleMajor, '기타'), false);
  assert.equal(catMatch(doubleMajor, '교양·일반'), true);
});

test('slotDayBandMatch는 요일·시간대 경계를 정확히 나눈다', () => {
  const morning = { slots: [{ d: 1, s: 600, e: 690 }] }; // 10:00
  const noonEdge = { slots: [{ d: 1, s: 720, e: 800 }] }; // 12:00 정각
  const eveningEdge = { slots: [{ d: 2, s: 1080, e: 1170 }] }; // 18:00 정각
  const lateAfternoon = { slots: [{ d: 2, s: 1079, e: 1170 }] };
  const untimed = { slots: [] };

  // 둘 다 미지정이면 슬롯 없어도 통과
  assert.equal(slotDayBandMatch(untimed, '', '전체'), true);
  // 필터 지정 시 슬롯 없으면 불통과
  assert.equal(slotDayBandMatch(untimed, '1', '전체'), false);
  assert.equal(slotDayBandMatch(untimed, '', '오전'), false);

  // 요일 매칭
  assert.equal(slotDayBandMatch(morning, '1', '전체'), true);
  assert.equal(slotDayBandMatch(morning, '2', '전체'), false);

  // 시간대 경계 — 오전 <720, 오후 720~1079, 저녁 ≥1080
  assert.equal(slotDayBandMatch(morning, '', '오전'), true);
  assert.equal(slotDayBandMatch(morning, '', '오후'), false);
  assert.equal(slotDayBandMatch(noonEdge, '', '오전'), false);
  assert.equal(slotDayBandMatch(noonEdge, '', '오후'), true);
  assert.equal(slotDayBandMatch(lateAfternoon, '', '오후'), true);
  assert.equal(slotDayBandMatch(lateAfternoon, '', '저녁'), false);
  assert.equal(slotDayBandMatch(eveningEdge, '', '오후'), false);
  assert.equal(slotDayBandMatch(eveningEdge, '', '저녁'), true);

  // 요일+시간대 결합 — 둘 다 만족해야
  assert.equal(slotDayBandMatch(morning, '1', '오전'), true);
  assert.equal(slotDayBandMatch(morning, '2', '오전'), false);
  assert.equal(slotDayBandMatch(morning, '1', '오후'), false);
});

test('deptMatches는 공백 무시 부분문자열 양방향 매칭', () => {
  assert.equal(deptMatches('컴퓨터공학부', '컴퓨터 공학부'), true);
  assert.equal(deptMatches('IT응용시스템공학과', 'IT응용'), true);
  assert.equal(deptMatches('IT응용', 'IT응용시스템공학과'), true);
  assert.equal(deptMatches('국어국문전공', '영어영문학부'), false);
  assert.equal(deptMatches('', '컴퓨터공학부'), false);
  // 빈 필터 문자열은 includes('')가 항상 참이라 매칭됨 — 현재 의미론 문서화.
  // timetable-recommendations의 동명 함수(양쪽 비어 있으면 불일치)와 다른 축이다.
  assert.equal(deptMatches('컴퓨터공학부', ''), true);
});

test('deptPoolOf는 확정·후보·실패를 구분한다', () => {
  const depts = ['IT응용시스템공학과', '모바일소프트웨어트랙', '빅데이터트랙', '영어영문학부'];
  assert.deepEqual(deptPoolOf('IT응용시스템공학과', depts), ['IT응용시스템공학과']);
  assert.deepEqual(deptPoolOf('컴퓨터공학부', depts), ['IT응용시스템공학과', '모바일소프트웨어트랙', '빅데이터트랙']);
  assert.equal(deptPoolOf('존재하지않는학과', depts), null);
  assert.equal(deptPoolOf('', depts), null);
});
