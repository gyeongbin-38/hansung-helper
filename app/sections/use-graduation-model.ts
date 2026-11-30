import { useMemo } from 'react';
import type { Catalog, CourseSection } from '@/lib/data/catalog';
import { evaluate, type AdmissionType } from '@/lib/data/graduation';
import { verifiedDeptGuide } from '@/lib/data/verified-dept-guide';
import { graduationRuleLink } from '@/lib/data/graduation-links';
import { mergeCompleted, resolveEarnedCredits } from '@/lib/data/info';
import { matchEnrollment } from '@/lib/data/lms';
import { deptRuleTargets, rulesetMatchesDept } from '@/lib/data/dept-rules';
import { deptPageMatches, type DeptPageKind } from '@/lib/data/dept-pages';
import { staleLabel } from '@/lib/data/freshness';
import { targetProgress } from '@/lib/data/visual-progress';
import { deptPoolOf, useDeptPages, useDeptRules, useNow } from './catalog';
import type { Data } from './data';

/** 졸업 섹션의 계산 계층 — 수집본 병합·학과 규정 해석·요건 평가·검색을
 *  한 훅에 모은다. 렌더는 graduation.tsx가 담당하고 여기서는 파생값만 만든다.
 *  모든 분기는 data/catalog/planned/admissionType/q의 순수 함수다. */
export function useGraduationModel({
  data,
  catalog,
  planned,
  admissionType,
  q,
}: {
  data: Data;
  catalog: Catalog | null;
  planned: CourseSection[];
  admissionType: AdmissionType;
  q: string;
}) {
  const guide = verifiedDeptGuide(data.dept, Number(data.year));
  const { snap: deptRules, failed: deptRulesFailed, retry: retryDeptRules } =
    useDeptRules();
  const { snap: deptPages } = useDeptPages();
  const now = useNow(30000);
  const rulesStale = deptRules
    ? staleLabel(deptRules.fetchedAt, now)
    : null;
  const lmsStale = data.lms
    ? staleLabel(data.lms.fetchedAt, now, 7)
    : null;
  const info = data.info;
  const gradePages = info?.diag?.pages.filter((p) => p.slot === 'grades') ?? [];
  const gradesUnverified = gradePages.length > 0 && !gradePages.some((p) => p.ok);
  // 종합정보 수집본 + 사용자 수동 입력 병합 — 같은 과목은 수집본 우선,
  // 수동 목록(data.completed) 자체는 변경하지 않는다.
  const merged = useMemo(
    () => mergeCompleted(data.completed, info?.completed),
    [data.completed, info],
  );
  const infoStale = info ? staleLabel(info.fetchedAt, now, 30) : null;
  const pool = useMemo(
    () =>
      catalog
        ? deptPoolOf(data.dept, [...new Set(catalog.sections.map((s) => s.dept))])
        : null,
    [catalog, data.dept],
  );
  const myDeptPages = useMemo(() => {
    if (!deptPages) return null;
    const byKind = new Map<DeptPageKind, (typeof deptPages.pages)[number]>();
    for (const p of deptPages.pages) {
      if (p.error || !deptPageMatches(p.deptLabel, data.dept, pool)) continue;
      if (!byKind.has(p.kind)) byKind.set(p.kind, p);
    }
    return byKind.size ? byKind : null;
  }, [deptPages, data.dept, pool]);
  const myRules = useMemo(() => {
    if (!deptRules) return null;
    // 같은 학과에 규정 페이지가 여러 곳이면 내용이 풍부한 쪽을 선택한다
    // (예: 첨부 문서만 있는 페이지 vs 규정 본문이 있는 페이지)
    const richness = (r: (typeof deptRules.items)[number]) =>
      (r.yearTable ? 1e6 : 0) +
      r.lines.length * 100 +
      (r.attachment ? 1 : 0) +
      (r.image ? 1 : 0);
    const matches = deptRules.items
      .filter((r) => rulesetMatchesDept(r, data.dept, pool))
      .sort((a, b) => richness(b) - richness(a));
    return matches[0] ?? null;
  }, [deptRules, data.dept, pool]);
  // 학번-컬럼 규정표 → 학과 기준 해석 (검증된 yearTable이 있는 학과만)
  const deptTargets = useMemo(() => {
    const year = parseInt(data.year, 10);
    if (!myRules || !Number.isInteger(year)) return null;
    return deptRuleTargets(myRules, year);
  }, [myRules, data.year]);
  // 규정표에서 내 학번 컬럼 위치 — 하이라이트용
  const myColIdx = deptTargets?.columnIndex ?? -1;
  // COSMOS 수강 과목 — 이름 매칭만으로는 이수 미확정이므로 표시 전용.
  // 수업 현황의 수동 매칭 보정(lmsMatch)도 같은 결과에 반영된다.
  const enrolled = useMemo(
    () =>
      data.lms && catalog
        ? matchEnrollment(data.lms, catalog, data.lmsMatch)
        : [],
    [data.lms, catalog, data.lmsMatch],
  );
  // 비교과 포인트는 학교 수집값을 우선한다 — 수동 입력은 수집이
  // 없을 때의 폴백이다.
  const infoPoints = info?.points;
  const earnedCredits = resolveEarnedCredits(merged, info?.credits, data.credits);
  const results = useMemo(() => {
    const year = parseInt(data.year, 10);
    const pts = infoPoints ?? parseInt(data.points, 10);
    return evaluate(merged, planned, data.ruleOverrides, {
      admitYear: Number.isInteger(year) ? year : undefined,
      admissionType,
      points: Number.isInteger(pts) ? pts : undefined,
      deptTargets: deptTargets ?? undefined,
    }).map(r => r.rule.id !== 'total' || earnedCredits === null ? r : {
      ...r,
      earned: earnedCredits,
      status: r.required === null || r.uncertainCredits ? 'unknown' as const
        : earnedCredits >= r.required ? 'met' as const : 'progress' as const,
    });
  }, [
    merged,
    earnedCredits,
    planned,
    data.ruleOverrides,
    data.year,
    data.points,
    infoPoints,
    deptTargets,
    admissionType,
  ]);
  const baselineResults = useMemo(() => {
    const year = parseInt(data.year, 10);
    const pts = infoPoints ?? parseInt(data.points, 10);
    return evaluate(merged, planned, {}, {
      admitYear: Number.isInteger(year) ? year : undefined,
      admissionType,
      points: Number.isInteger(pts) ? pts : undefined,
      deptTargets: deptTargets ?? undefined,
    });
  }, [merged, planned, data.year, data.points, infoPoints, deptTargets, admissionType]);
  const total = results[0];
  // 미입력과 실제 0을 구분한다 — 이수 과목이 하나도 없거나 포인트가 비어
  // 있으면 "0 이수"가 아니라 "미입력"으로 표시해야 오해가 없다.
  const completedEmpty = merged.length === 0;
  const pointsEmpty =
    infoPoints === undefined && !(data.points ?? '').trim();
  const missingInput = (r: (typeof results)[number]) =>
    r.rule.id === 'total' ? earnedCredits === null : r.rule.source === 'points' ? pointsEmpty : completedEmpty;
  const matches = useMemo(() => {
    if (!catalog || q.length < 2) return [];
    const done = new Set(data.completed.map((c) => c.code));
    return catalog.sections
      .filter(
        (s) =>
          !done.has(s.code) &&
          (s.name + s.code + s.dept).includes(q),
      )
      .slice(0, 8);
  }, [catalog, q, data.completed]);
  // 낙제 과목 — 학교 수집 + 수기 병합(같은 과목은 수집 우선), 지도 '재수강 필요' 표시용
  const failedRows: { code: string; name: string; grade?: string; semester?: string; src: 'info' | 'manual' }[] = useMemo(() => {
    const seen = new Set<string>();
    return [
      ...(info?.failedCourses ?? []).map((c) => ({ ...c, src: 'info' as const })),
      ...(data.failedCourses ?? []).map((c) => ({ ...c, src: 'manual' as const })),
    ].filter((c) => {
      const k = c.code + '|' + c.name;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [info?.failedCourses, data.failedCourses]);

  const shown = (r: (typeof results)[number]) => r.earned;
  const pct = (r: (typeof results)[number]) =>
    targetProgress(shown(r), r.required)?.percent ?? 0;

  // 계산 대기 단계 — 비어 있는 입력을 순서대로 안내한다
  const profileMissing = [
    !data.dept || data.dept === '소속 미입력' ? '학과' : '',
    !data.year ? '입학연도' : '',
  ].filter(Boolean);
  const ruleLink = graduationRuleLink({
    department: data.dept,
    pool,
    rule: myRules,
    guide,
    admissionType,
  });
  const gradSteps: { label: string; done: boolean; route?: string; input?: boolean; url?: string }[] = [
    {
      label: '내 정보에 소속 학과·입학연도 입력',
      done: profileMissing.length === 0,
      route: 'profile',
    },
    {
      label: merged.length ? '이수 내역 확인' : '이수한 과목 입력',
      done: merged.length > 0,
      input: true,
    },
    {
      label: ruleLink.departmentSpecific ? '내 학과 공식 규정 확인' : '학교 공통 이수체계 확인 (학과 규정 확인 필요)',
      done: ruleLink.departmentSpecific,
      url: ruleLink.url,
    },
  ];
  const pendingSteps = gradSteps.filter((s) => !s.done);

  return {
    guide,
    deptRules,
    deptRulesFailed,
    retryDeptRules,
    deptPages,
    rulesStale,
    lmsStale,
    info,
    gradesUnverified,
    merged,
    infoStale,
    pool,
    myDeptPages,
    myRules,
    deptTargets,
    myColIdx,
    enrolled,
    infoPoints,
    earnedCredits,
    results,
    baselineResults,
    total,
    missingInput,
    matches,
    failedRows,
    shown,
    pct,
    ruleLink,
    gradSteps,
    pendingSteps,
  };
}
