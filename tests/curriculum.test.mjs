import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRequiredTrack,
  findRetakeCandidates,
  majorLabel,
  missingRequiredCodeSet,
  missingRequiredSiblings,
  pickCourseCandidate,
  pickCurriculumSemester,
  resolveStudentTracks,
  resolveWantedMajorNames,
} from '../lib/data/curriculum.ts';

const INDEX = {
  semesters: {
    '2019-2': { majors: {} },
    '2020-1': { majors: {} },
    '2022-1': { majors: {} },
    '2023-1': { majors: {} },
    '2023-2': { majors: {} },
  },
};

const c = (code, name, kind, year = '2') => ({ code, name, kind, credits: 3, year });

const CURRICULUM = {
  semester: '2023-1',
  majors: {
    V020: {
      name: '[V020] 컴퓨터공학부',
      courses: [c('K0001', '공학기초', '전필', '1'), c('K0002', '공학수학', '전선'), c('K0011', '캡스톤디자인', '전필', '4')],
    },
    V021: {
      name: '[V021] 모바일소프트웨어트랙',
      courses: [c('K0010', '모바일프로그래밍', '전필', '2'), c('K0011', '캡스톤디자인', '전필', '4'), c('K0012', '선택과목', '전선')],
    },
    A040: {
      name: '[A040] 영어영문학부',
      courses: [c('P0001', '영문학개론', '전필', '1')],
    },
    L11E: {
      name: '[L11E] 교양필수',
      courses: [c('L0001', '글쓰기', '교필', '1'), c('L0002', '영어', '교필', '1')],
    },
    L11F: {
      name: '[L11F] 선택필수교양',
      courses: [c('L0010', '인문선택A', '선필교'), c('L0011', '인문선택B', '선필교')],
    },
  },
};

const EQUIV = {
  groups: {
    g1: { name: '모바일프로그래밍', courses: [{ code: 'K0010', name: '모바일프로그래밍' }, { code: 'K0099', name: '스마트폰프로그래밍' }] },
  },
};

test('입학연도 → 당해 1학기 우선, 없으면 2학기, 없으면 가장 가까운 학기', () => {
  assert.equal(pickCurriculumSemester(2023, INDEX), '2023-1');
  assert.equal(pickCurriculumSemester(2020, INDEX), '2020-1');
  assert.equal(pickCurriculumSemester(2021, INDEX), '2022-1'); // 2021 없음 → 가장 가까운 이후
  assert.equal(pickCurriculumSemester(2024, INDEX), '2023-2'); // 이후 없음 → 가장 가까운 이전
  assert.equal(pickCurriculumSemester(undefined, INDEX), null);
  assert.equal(pickCurriculumSemester(2023, null), null);
  assert.equal(pickCurriculumSemester(2023, { semesters: {} }), null);
});

test('전공명 라벨에서 코드 접두를 제거한다', () => {
  assert.equal(majorLabel('[V021] 모바일소프트웨어트랙'), '모바일소프트웨어트랙');
  assert.equal(majorLabel('교양필수'), '교양필수');
});

test('학부 입력 시 학부 공통 + 형제 트랙 전공을 함께 보여준다', () => {
  const t = buildRequiredTrack({ curriculum: CURRICULUM, deptInput: '컴퓨터공학부', completed: [] });
  const majors = t.groups.filter((g) => g.role.startsWith('major'));
  assert.deepEqual(majors.map((g) => g.title).sort(), ['모바일소프트웨어트랙', '컴퓨터공학부']);
  assert.equal(majors.find((g) => g.title === '컴퓨터공학부').role, 'major-common');
  assert.equal(majors.find((g) => g.title === '모바일소프트웨어트랙').role, 'major-track');
  // 캡스톤디자인이 공통·트랙에 중복으로 있어도 총계는 코드 기준 중복 제거
  assert.equal(t.requiredTotal, 3 + 2); // K0001·K0010·K0011 + 교필 2
});

test('전필·교필 과목의 이수 여부를 과목 단위로 판정한다', () => {
  const t = buildRequiredTrack({
    curriculum: CURRICULUM,
    deptInput: '모바일소프트웨어트랙',
    completed: [
      { code: 'K0010', name: '모바일프로그래밍' },
      { code: 'L0001', name: '글쓰기' },
    ],
    plannedCodes: new Set(['K0011']),
    offeredCodes: new Set(['L0002', 'K0099']),
  });
  const mobile = t.groups.find((g) => g.title === '모바일소프트웨어트랙');
  assert.equal(mobile.courses.find((x) => x.code === 'K0010').status, 'done');
  assert.equal(mobile.courses.find((x) => x.code === 'K0011').status, 'planned');
  const genReq = t.groups.find((g) => g.role === 'gen-required');
  assert.equal(genReq.courses.find((x) => x.code === 'L0001').status, 'done');
  const eng = genReq.courses.find((x) => x.code === 'L0002');
  assert.equal(eng.status, 'missing');
  assert.equal(eng.offered, true);
  // requiredDone/Total은 선택필수교양을 제외한 전필+교필 기준
  assert.equal(t.requiredTotal, 1 + 2 + 2); // 학부 공통 1 + 트랙 2 + 교필 2
  assert.equal(t.requiredDone, 2); // K0010 + L0001
});

test('트랙 입력 시 해당 트랙 + 학부 공통 전공을 함께 해석한다', () => {
  const t = buildRequiredTrack({ curriculum: CURRICULUM, deptInput: '모바일소프트웨어트랙', completed: [] });
  const majors = t.groups.filter((g) => g.role.startsWith('major'));
  assert.ok(majors.some((g) => g.title === '컴퓨터공학부'), '학부 공통 포함');
  assert.ok(majors.some((g) => g.title === '모바일소프트웨어트랙'), '트랙 포함');
});

test('동일과목(폐지 과목) 이수를 인정한다', () => {
  const t = buildRequiredTrack({
    curriculum: CURRICULUM,
    deptInput: '모바일소프트웨어트랙',
    completed: [{ code: 'K0099', name: '스마트폰프로그래밍' }],
    equiv: EQUIV,
  });
  const mobile = t.groups.find((g) => g.title === '모바일소프트웨어트랙');
  const course = mobile.courses.find((x) => x.code === 'K0010');
  assert.equal(course.status, 'done');
  assert.equal(course.matchedName, '스마트폰프로그래밍');
});

test('동일과목 스냅샷이 없으면 코드·과목명으로만 판정한다', () => {
  const t = buildRequiredTrack({
    curriculum: CURRICULUM,
    deptInput: '모바일소프트웨어트랙',
    completed: [{ code: 'K0099', name: '스마트폰프로그래밍' }],
  });
  const mobile = t.groups.find((g) => g.title === '모바일소프트웨어트랙');
  assert.equal(mobile.courses.find((x) => x.code === 'K0010').status, 'missing');
});

const DUP_CURRICULUM = {
  semester: '2023-1',
  majors: {
    L11E: {
      name: '[L11E] 교양필수',
      courses: [
        c('REQ0020', '사고와 표현(읽기와 쓰기)', '교필', '1'),
        c('REQ0021', '사고와 표현(읽기와 쓰기)', '교필', '1'),
        c('REQ0022', '사고와 표현(발표와 토론)', '교필', '1'),
        c('REQ0023', '사고와 표현(발표와 토론)', '교필', '1'),
        c('L0001', '글쓰기', '교필', '1'),
      ],
    },
  },
};

const DUP_EQUIV = {
  groups: {
    g1: { name: '사고와 표현(읽기와 쓰기)', courses: [{ code: 'REQ0020', name: '사고와 표현(읽기와 쓰기)' }, { code: 'REQ0021', name: '사고와 표현(읽기와 쓰기)' }] },
    g2: { name: '사고와 표현(발표와 토론)', courses: [{ code: 'REQ0022', name: '사고와 표현(발표와 토론)' }, { code: 'REQ0023', name: '사고와 표현(발표와 토론)' }] },
  },
};

test('교육과정이 같은 동일과목을 두 번 열거하면 한 과목으로 합친다', () => {
  const t = buildRequiredTrack({ curriculum: DUP_CURRICULUM, deptInput: '컴퓨터공학부', completed: [], equiv: DUP_EQUIV });
  const gen = t.groups.find((g) => g.role === 'gen-required');
  assert.equal(gen.courses.length, 3);
  assert.deepEqual(gen.courses.map((x) => x.code), ['L0001', 'REQ0022', 'REQ0020']);
  assert.equal(t.requiredTotal, 3);
  // 다른 동일과목 그룹의 동명 과목은 서로 다른 요건이므로 유지
  assert.ok(gen.courses.some((x) => x.name.includes('읽기와 쓰기')));
  assert.ok(gen.courses.some((x) => x.name.includes('발표와 토론')));
});

test('동일과목 스냅샷이 없으면 중복 열거도 코드가 다르면 별도 과목으로 둔다', () => {
  const t = buildRequiredTrack({ curriculum: DUP_CURRICULUM, deptInput: '컴퓨터공학부', completed: [] });
  const gen = t.groups.find((g) => g.role === 'gen-required');
  assert.equal(gen.courses.length, 5);
});

test('선택필수교양은 필수 총계에서 제외한다', () => {
  const t = buildRequiredTrack({ curriculum: CURRICULUM, deptInput: '영어영문학부', completed: [] });
  const sel = t.groups.find((g) => g.role === 'gen-selective');
  assert.ok(sel);
  assert.equal(sel.courses.length, 2);
  assert.equal(t.requiredTotal, 1 + 2); // 영문 전필 1 + 교필 2
});

test('학과 미입력·미해석이어도 교양 그룹은 보여준다', () => {
  const t = buildRequiredTrack({ curriculum: CURRICULUM, deptInput: '', completed: [] });
  assert.ok(t.groups.every((g) => g.role.startsWith('gen')));
});

test('F 받은 필수 과목을 재수강 대상으로 표시한다', () => {
  const t = buildRequiredTrack({
    curriculum: CURRICULUM,
    deptInput: '모바일소프트웨어트랙',
    completed: [],
    failed: [{ code: 'K0010', name: '모바일프로그래밍', grade: 'F' }],
  });
  const mobile = t.groups.find((g) => g.title === '모바일소프트웨어트랙');
  const course = mobile.courses.find((x) => x.code === 'K0010');
  assert.equal(course.status, 'missing');
  assert.equal(course.failed, 'F');
});

test('동일과목 폐지 과목의 F도 후속 과목의 재수강으로 인정한다', () => {
  const t = buildRequiredTrack({
    curriculum: CURRICULUM,
    deptInput: '모바일소프트웨어트랙',
    completed: [],
    failed: [{ code: 'K0099', name: '스마트폰프로그래밍', grade: 'F' }],
    equiv: EQUIV,
  });
  const mobile = t.groups.find((g) => g.title === '모바일소프트웨어트랙');
  assert.equal(mobile.courses.find((x) => x.code === 'K0010').failed, 'F');
});

test('이후 이수에 성공한 과목은 재수강 표시를 하지 않는다', () => {
  const t = buildRequiredTrack({
    curriculum: CURRICULUM,
    deptInput: '모바일소프트웨어트랙',
    completed: [{ code: 'K0010', name: '모바일프로그래밍' }],
    failed: [{ code: 'K0010', name: '모바일프로그래밍', grade: 'F' }],
  });
  const mobile = t.groups.find((g) => g.title === '모바일소프트웨어트랙');
  const course = mobile.courses.find((x) => x.code === 'K0010');
  assert.equal(course.status, 'done');
  assert.equal(course.failed, undefined);
});

test('C+ 이하 개설 과목만 평점 개선 재수강 후보가 된다', () => {
  const out = findRetakeCandidates({
    completed: [
      { code: 'K0010', name: '모바일프로그래밍', credits: 3, grade: 'C+' },
      { code: 'K0001', name: '공학기초', credits: 3, grade: 'A0' },
      { code: 'K0011', name: '캡스톤디자인', credits: 3, grade: 'D0' },
      { code: 'L0001', name: '글쓰기', credits: 2, grade: 'C0' },
    ],
    offeredCodes: new Set(['K0010', 'K0011']),
  });
  assert.deepEqual(out.map((r) => r.code), ['K0011', 'K0010']); // 낮은 성적순
  assert.equal(out[0].grade, 'D0');
});

test('폐지 과목도 동일과목 개설로 재수강 인정된다', () => {
  const out = findRetakeCandidates({
    completed: [{ code: 'K0099', name: '스마트폰프로그래밍', credits: 3, grade: 'D+' }],
    offeredCodes: new Set(['K0010']),
    equiv: EQUIV,
  });
  assert.equal(out.length, 1);
  assert.equal(out[0].offeredCode, 'K0010');
});

test('이미 계획에 담은 과목과 미개설 과목은 재수강 후보에서 제외한다', () => {
  const out = findRetakeCandidates({
    completed: [
      { code: 'K0010', name: '모바일프로그래밍', credits: 3, grade: 'C+' },
      { code: 'K0001', name: '공학기초', credits: 3, grade: 'C0' },
    ],
    offeredCodes: new Set(['K0010', 'K0001']),
    plannedCodes: new Set(['K0010']),
  });
  assert.deepEqual(out.map((r) => r.code), ['K0001']);
});

test('missingRequiredCodeSet — 미이수 필수 + 동일과목 확장, 이수·계획·선필교 제외', () => {
  const t = buildRequiredTrack({
    curriculum: CURRICULUM,
    deptInput: '컴퓨터공학부',
    completed: [{ code: 'K0001', name: '공학기초' }],
    plannedCodes: new Set(['L0001']),
    equiv: EQUIV,
  });
  const { groups } = resolveStudentTracks(t, { track: '모바일소프트웨어트랙' });
  const set = missingRequiredCodeSet({ groups, equiv: EQUIV });
  // 공학기초(이수)·글쓰기(계획)는 빠지고, 캡스톤·영어·모바일프로그래밍(+형제 K0099)이 든다
  assert.ok(set.has('K0011') && set.has('L0002') && set.has('K0010') && set.has('K0099'));
  assert.ok(!set.has('K0001') && !set.has('L0001'));
  // 선택필수교양은 개별 과목이 필수가 아니므로 제외
  assert.ok(!set.has('L0010') && !set.has('L0011'));
});

// 빅데이터트랙을 추가해 트랙이 둘인 학부 — 미지정 시 트랙 판정을 시험한다
const MULTI_CURR = {
  semester: '2023-1',
  majors: {
    V020: { name: '[V020] 컴퓨터공학부', courses: [c('K0001', '공학기초', '전필', '1')] },
    V021: { name: '[V021] 모바일소프트웨어트랙', courses: [c('K0010', '모바일프로그래밍', '전필', '2')] },
    V022: { name: '[V022] 빅데이터트랙', courses: [c('K0020', '빅데이터분석', '전필', '2')] },
    L11E: { name: '[L11E] 교양필수', courses: [c('L0001', '글쓰기', '교필', '1')] },
  },
};

test('missingRequiredCodeSet — 트랙 미지정·다중 트랙이면 트랙 과목을 제외한다', () => {
  const t = buildRequiredTrack({ curriculum: MULTI_CURR, deptInput: '컴퓨터공학부', completed: [] });
  const none = missingRequiredCodeSet({ groups: resolveStudentTracks(t, {}).groups });
  assert.ok(!none.has('K0010') && !none.has('K0020') && none.has('K0001') && none.has('L0001'));
  const other = missingRequiredCodeSet({
    groups: resolveStudentTracks(t, { track: '빅데이터트랙' }).groups,
  });
  assert.ok(!other.has('K0010') && other.has('K0020'));
});

test('missingRequiredCodeSet — 트랙이 하나뿐이면 미지정이라도 그 트랙 과목을 포함한다', () => {
  // 지도 로드맵과 같은 판정 — 트랙이 하나뿐인 학부의 학생은 그 트랙 소속으로 간주
  const t = buildRequiredTrack({ curriculum: CURRICULUM, deptInput: '컴퓨터공학부', completed: [] });
  const set = missingRequiredCodeSet({ groups: resolveStudentTracks(t, {}).groups });
  assert.ok(set.has('K0010') && set.has('K0011') && set.has('L0001'));
});

test('missingRequiredSiblings — 형제 코드만 원래 필수 과목명으로 매핑한다', () => {
  const t = buildRequiredTrack({
    curriculum: CURRICULUM,
    deptInput: '컴퓨터공학부',
    completed: [],
    equiv: EQUIV,
  });
  const { groups } = resolveStudentTracks(t, { track: '모바일소프트웨어트랙' });
  const map = missingRequiredSiblings({ groups, equiv: EQUIV });
  assert.equal(map.get('K0099'), '모바일프로그래밍');
  assert.ok(!map.has('K0010')); // 직접 코드는 넣지 않는다
  assert.ok(!map.has('K0011')); // 동일과목 그룹 없는 코드도 없다
});

test('재수강 후보는 A0 갱신 시 평점 상승폭이 큰 순으로 정렬한다', () => {
  const out = findRetakeCandidates({
    completed: [
      { code: 'L0001', name: '글쓰기', credits: 1, grade: 'D0' },   // (4.0-1.0)*1 = 3.0
      { code: 'K0010', name: '모바일프로그래밍', credits: 3, grade: 'C+' }, // (4.0-2.5)*3 = 4.5
    ],
    offeredCodes: new Set(['L0001', 'K0010']),
  });
  assert.deepEqual(out.map((r) => r.code), ['K0010', 'L0001']); // 학점 가중 — D0라도 1학점이면 후순위
});

test('총 이수학점을 주면 후보별 예상 평점 상승폭을 계산한다', () => {
  const out = findRetakeCandidates({
    completed: [{ code: 'K0010', name: '모바일프로그래밍', credits: 3, grade: 'C+' }],
    offeredCodes: new Set(['K0010']),
    totalCredits: 100,
  });
  assert.ok(Math.abs(out[0].gain - 0.045) < 0.001); // 4.5 / 100
  const noTotal = findRetakeCandidates({
    completed: [{ code: 'K0010', name: '모바일프로그래밍', credits: 3, grade: 'C+' }],
    offeredCodes: new Set(['K0010']),
  });
  assert.equal(noTotal[0].gain, undefined); // 총학점을 모르면 추정하지 않는다
});

test('자유 담기 후보 선택 — 정확 일치 우선, 부분 일치는 1건만', () => {
  const CANDS = [
    { code: 'V020007', name: '객체지향언어2', credits: 3 },
    { code: 'V020008', name: '객체지향프로그래밍', credits: 3 },
    { code: 'U121015', name: '문화기술과 사회변동', credits: 2 },
  ];
  // '이름 (코드)' — datalist 선택값 그대로
  assert.equal(pickCourseCandidate(CANDS, '객체지향언어2 (V020007)')?.code, 'V020007');
  // 코드 정확 일치 — 대소문자 무관
  assert.equal(pickCourseCandidate(CANDS, 'u121015')?.code, 'U121015');
  // 이름 정확 일치
  assert.equal(pickCourseCandidate(CANDS, '문화기술과 사회변동')?.code, 'U121015');
  // 부분 일치 1건 → 그 항목
  assert.equal(pickCourseCandidate(CANDS, '사회변동')?.code, 'U121015');
  // 부분 일치 여러 건 → 모호해서 undefined
  assert.equal(pickCourseCandidate(CANDS, '객체지향'), undefined);
  // 없음·빈 입력 → undefined
  assert.equal(pickCourseCandidate(CANDS, '없는과목'), undefined);
  assert.equal(pickCourseCandidate(CANDS, '  '), undefined);
});

test('resolveWantedMajorNames — 학부 패밀리와 모호 입력을 buildRequiredTrack과 같은 규칙으로 해석한다', () => {
  const NAMES = ['컴퓨터공학부', 'IT응용시스템공학과', '모바일소프트웨어트랙', '빅데이터트랙', '영어영문학부'];
  // 패밀리 키 직접 입력 → 키 + 형제 전공 전부 wanted, 형제만 family
  const fam = resolveWantedMajorNames('컴퓨터공학부', NAMES);
  assert.deepEqual([...fam.wanted].sort(), ['IT응용시스템공학과', '모바일소프트웨어트랙', '빅데이터트랙', '컴퓨터공학부']);
  assert.deepEqual([...fam.family].sort(), ['IT응용시스템공학과', '모바일소프트웨어트랙', '빅데이터트랙']);
  // 트랙 직접 입력 → 트랙 + 소속 패밀리 전체
  const track = resolveWantedMajorNames('모바일소프트웨어트랙', NAMES);
  assert.ok(track.wanted.has('모바일소프트웨어트랙'));
  assert.ok(track.wanted.has('컴퓨터공학부'));
  // 무관 학과 → 본인만
  const other = resolveWantedMajorNames('영어영문학부', NAMES);
  assert.deepEqual([...other.wanted], ['영어영문학부']);
  assert.equal(other.family.size, 0);
  // 빈 입력 → 빈 집합
  assert.equal(resolveWantedMajorNames('', NAMES).wanted.size, 0);
});

// ── resolveStudentTracks — 소속 트랙 해석 + 학생 기준 그룹 필터 ──

const tg = (key, title, role, codes) => ({
  key,
  title,
  role,
  courses: codes.map((code) => ({ code, name: 'n' + code, credits: 3, year: '2', status: 'missing', offered: false })),
});

// 컴퓨터공학부처럼 트랙이 둘인 학부 — 공통·트랙·교양 그룹을 모두 갖춘다
const MULTI_TRACK = {
  groups: [
    tg('major:V020', '컴퓨터공학부', 'major-common', ['K0001']),
    tg('major:V021', '모바일소프트웨어트랙', 'major-track', ['K0010']),
    tg('major:V022', '빅데이터트랙', 'major-track', ['K0020']),
    tg('gen:req:L11E', '교양필수', 'gen-required', ['L0001']),
    tg('gen:sel:L11F', '선택필수교양', 'gen-selective', ['L0010']),
  ],
  requiredDone: 0,
  requiredTotal: 0,
};

test('소속 트랙이 있으면 그 트랙 + 공통·교양만 남기고 형제 트랙과 선택필수를 뺀다', () => {
  const r = resolveStudentTracks(MULTI_TRACK, { tracks: ['모바일소프트웨어트랙'] });
  assert.deepEqual(r.myTracks, ['모바일소프트웨어트랙']);
  assert.deepEqual(
    r.groups.map((g) => g.title),
    ['컴퓨터공학부', '모바일소프트웨어트랙', '교양필수'],
  );
  assert.ok(r.isMyTrack('모바일소프트웨어트랙'));
  assert.ok(!r.isMyTrack('빅데이터트랙'));
});

test('수집 트랙(tracks)이 수기 선택(track)보다 우선한다', () => {
  const r = resolveStudentTracks(MULTI_TRACK, {
    tracks: ['빅데이터트랙'],
    track: '모바일소프트웨어트랙',
  });
  assert.ok(r.isMyTrack('빅데이터트랙'));
  assert.ok(!r.isMyTrack('모바일소프트웨어트랙'));
});

test('수집 트랙이 없으면 수기 선택 트랙을 쓴다', () => {
  const r = resolveStudentTracks(MULTI_TRACK, { track: '빅데이터트랙' });
  assert.deepEqual(r.myTracks, ['빅데이터트랙']);
  assert.ok(r.groups.some((g) => g.title === '빅데이터트랙'));
  assert.ok(!r.groups.some((g) => g.title === '모바일소프트웨어트랙'));
});

test('트랙 정보가 없고 트랙이 여럿이면 전공 트랙을 세지 않는다', () => {
  const r = resolveStudentTracks(MULTI_TRACK, {});
  assert.deepEqual(r.myTracks, []);
  assert.ok(!r.groups.some((g) => g.role === 'major-track'));
  // 공통·교양은 유지
  assert.ok(r.groups.some((g) => g.role === 'major-common'));
  assert.ok(r.groups.some((g) => g.role === 'gen-required'));
});

test('트랙 정보가 없어도 트랙이 하나뿐이면 그 트랙으로 간주한다', () => {
  const single = {
    groups: [
      tg('major:V020', '컴퓨터공학부', 'major-common', ['K0001']),
      tg('major:V021', '모바일소프트웨어트랙', 'major-track', ['K0010']),
    ],
    requiredDone: 0,
    requiredTotal: 0,
  };
  const r = resolveStudentTracks(single, {});
  assert.ok(r.groups.some((g) => g.title === '모바일소프트웨어트랙'));
});

test('학과 입력이 트랙명과 같으면 소속 트랙으로 인정한다', () => {
  const r = resolveStudentTracks(MULTI_TRACK, { deptInput: '모바일소프트웨어트랙' });
  assert.deepEqual(r.myTracks, ['모바일소프트웨어트랙']);
  assert.ok(r.groups.some((g) => g.title === '모바일소프트웨어트랙'));
});

test('선택필수교양은 어떤 경우에도 학생 필수 그룹에 들어가지 않는다', () => {
  const r = resolveStudentTracks(MULTI_TRACK, { track: '빅데이터트랙' });
  assert.ok(!r.groups.some((g) => g.role === 'gen-selective'));
});
