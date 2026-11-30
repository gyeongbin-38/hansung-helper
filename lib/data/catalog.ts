import { koreanMatch } from './hangul.ts';
import { resolveDept } from './dept.ts';

/** One meeting of a section: d=요일(0월..6일), s/e=자정 이후 분. */
export type CourseSlot = { d: number; s: number; e: number };
export type CourseSection = {
  id: string;
  code: string;
  section: string;
  name: string;
  dept: string;
  deptCode: string;
  category: string;
  credits: number;
  year: string;
  professor: string;
  room: string;
  cross: boolean;
  online: boolean;
  untimed?: boolean;
  /** 원본 파일의 종료<시작 오기를 교시표(월수금 75분) 기준으로 보정한 분반 — 표시 시 확인 필요 */
  timeFixed?: boolean;
  slots: CourseSlot[];
};
export type Catalog = {
  semester: string;
  source: string;
  sourceFile: string;
  generatedAt: string;
  sectionCount: number;
  untimedCount: number;
  sections: CourseSection[];
};
export const DAY_SHORT = ['월', '화', '수', '목', '금', '토', '일'];
/** '2026-2' 같은 학기 문자열 → 한국 시간 기준 학기 시작 시각 (1학기 3/1, 2학기 9/1).
 *  해석 불가하면 null — 학기를 지어내지 않는다. */
export function semesterStartTs(semester: string): number | null {
  const m = semester.match(/(\d{4})\s*[-./]?\s*(\d)/);
  if (!m) return null;
  const y = +m[1];
  if (m[2] === '1') return Date.UTC(y, 2, 1) - 9 * 3600_000;
  if (m[2] === '2') return Date.UTC(y, 8, 1) - 9 * 3600_000;
  return null;
}
/** 원본 이수구분 → 졸업요건 계산용 그룹. 카탈로그의 표시용 catGroup과는 별도 축. */
export function gradGroup(category: string): string {
  if (category === '전필' || category === '전지') return '전공필수';
  if (category === '전선' || category === '전기' || category === 'MD전선'
    || category === '복전선' || category === '부전선' || category === '연전선')
    return '전공선택';
  if (category === '교필' || category === '선필교' || category === '일교'
    || category === '기초' || category === '핵심' || category === '소양'
    || category === '자율')
    return '교양';
  if (category === '일선') return '일반선택';
  return '기타';
}
export const GRAD_GROUPS = [
  '전공필수',
  '전공선택',
  '교양',
  '일반선택',
  '기타',
];
export function fmtMin(m: number) {
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
}
export function slotLabel(s: CourseSlot) {
  return `${DAY_SHORT[s.d]} ${fmtMin(s.s)}~${fmtMin(s.e)}`;
}
export function slotsLabel(s: CourseSection) {
  if (s.untimed || !s.slots.length) return '시간 미정';
  return s.slots.map(slotLabel).join(' · ');
}
/** 숫자 학년만 접미사를 붙이고 원자료의 '전학년'은 그대로 쓴다. */
export function yearLabel(year: string): string {
  const value = (year ?? '').trim();
  return /^\d+$/.test(value) ? `${value}학년` : value;
}
/** 원자료의 시간량 표기. 실제 수업 시간이나 온라인 분량으로 단정하지 않는다. */
export function sourceDurationLabel(s: CourseSection): string {
  return (s.room ?? '').match(/(?:^|\s)(\d+(?:\.\d+)?\s*시간)(?=\s|$)/)?.[1] ?? '';
}
/** 강의실 표시 — 원본 '온라인강좌 미래관B107'에서 방식 접두어를 벗겨
 *  실제 강의실만 돌려준다('미래관B107'). '온라인강좌' 단독이면 빈 문자열. */
export function roomLabel(s: CourseSection): string {
  return (s.room ?? '')
    .replace(/^온라인강좌\s*/, '')
    .replace(/(?:^|\s)\d+(?:\.\d+)?\s*시간(?=\s|$)/g, ' ')
    .replace(/^\s*\/\s*|\s*\/\s*$/g, '')
    .trim();
}
/** 수업 방식 표시 — 온라인/대면을 강의실과 분리해 보여준다 */
export function deliveryLabel(s: CourseSection): string {
  return s.online ? '온라인' : '대면';
}
/** 방식+장소 한 줄 표시 — '온라인 · 미래관B107' / '미래관B107' / '온라인' */
export function placeLabel(s: CourseSection): string {
  const room = roomLabel(s);
  if (s.online) return room ? `온라인 · ${room}` : '온라인';
  return room || s.room || '강의실 미정';
}
/** 요일별 수업 요약: 수업 수, 첫/끝 시각, 수업 사이 공강(30분 이상만). */
export type DaySummary = {
  count: number;
  first: number | null;
  last: number | null;
  gaps: { s: number; e: number }[];
};
export function daySummaries(planned: CourseSection[]): DaySummary[] {
  const out: DaySummary[] = Array.from({ length: 7 }, () => ({
    count: 0,
    first: null,
    last: null,
    gaps: [],
  }));
  for (let d = 0; d < 7; d++) {
    const ivs = planned
      .flatMap((s) => s.slots)
      .filter((sl) => sl.d === d)
      .sort((a, b) => a.s - b.s);
    if (!ivs.length) continue;
    const merged: CourseSlot[] = [];
    for (const iv of ivs) {
      const last = merged[merged.length - 1];
      if (last && iv.s <= last.e) last.e = Math.max(last.e, iv.e);
      else merged.push({ ...iv });
    }
    out[d].count = ivs.length;
    out[d].first = merged[0].s;
    out[d].last = merged[merged.length - 1].e;
    for (let i = 1; i < merged.length; i++) {
      const gap = merged[i].s - merged[i - 1].e;
      if (gap >= 30)
        out[d].gaps.push({ s: merged[i - 1].e, e: merged[i].s });
    }
  }
  return out;
}

/** 과목명·교수·코드·학과에 대한 한국어 검색 (초성·부분문자열). */
export function courseMatch(s: CourseSection, q: string) {
  return koreanMatch(`${s.name} ${s.professor} ${s.code} ${s.dept}`, q);
}

/** 넓은 카테고리 그룹 (표시는 원본 이수구분 유지). */
export function catGroup(s: CourseSection) {
  if (s.category === '전필') return '전필';
  if (s.category === '전선' || s.category === 'MD전선') return '전선';
  if (s.category === '전기') return '전기';
  return '교양·일반';
}

/** 카테고리 필터 매칭 — '전체'는 통과, '기타'는 넓은 그룹 밖 여부. */
export function catMatch(s: CourseSection, f: string) {
  if (f === '전체') return true;
  if (f === '기타') return !['전필', '전선', '교양·일반'].includes(catGroup(s));
  return catGroup(s) === f;
}

/**
 * 요일·시간대 필터 매칭 — 둘 다 미지정이면 통과. 시간대는 슬롯 시작 시각(분)으로
 * 오전 <720, 오후 720~1079, 저녁 ≥1080. 과목 탐색·시간표 짜기가 공유한다.
 */
export function slotDayBandMatch(s: CourseSection, day: string, band: string) {
  if (day === '' && band === '전체') return true;
  if (!s.slots.length) return false;
  const dayOk = day === '' || s.slots.some((sl) => sl.d === +day);
  const bandOk =
    band === '전체' ||
    s.slots.some((sl) =>
      band === '오전'
        ? sl.s < 720
        : band === '오후'
          ? sl.s >= 720 && sl.s < 1080
          : sl.s >= 1080,
    );
  return dayOk && bandOk;
}

export function deptMatches(a: string, b: string) {
  const na = a.replace(/\s+/g, '');
  const nb = b.replace(/\s+/g, '');
  return !!na && (na.includes(nb) || nb.includes(na));
}

/**
 * 프로필 학과명을 카탈로그 학과로 해석.
 * - 확정 → [해당 학과]
 * - 모호 → 후보 전체(학과 필터는 후보들로 적용)
 * - 매칭 실패 → null (학과 필터 비활성, 잘못된 결과 대신 전체 표시)
 */
export function deptPoolOf(
  deptInput: string,
  depts: string[],
): string[] | null {
  const r = resolveDept(deptInput, depts);
  if (r.dept) return [r.dept];
  if (r.candidates) return r.candidates;
  return null;
}

/** Sections that share a 시간표 슬롯 overlap on the same day. */
export function conflicts(target: CourseSection, planned: CourseSection[]) {
  const hits: CourseSection[] = [];
  for (const p of planned) {
    if (p.id === target.id) continue;
    if (
      target.slots.some((a) =>
        p.slots.some((b) => a.d === b.d && a.s < b.e && b.s < a.e),
      )
    )
      hits.push(p);
  }
  return hits;
}
