import { useRef } from 'react';
import type { Data } from './sections/data';
import type { Catalog } from '@/lib/data/catalog';

type PersistFn = (next: Data, msg?: string, complete?: boolean) => Promise<boolean>;

/** 학기 코드 칩 라벨 — 1·2 정규, 3·4 계절 */
export const SEMESTER_TERM_LABEL: Record<string, string> = {
  '1': '1학기',
  '2': '2학기',
  '3': '여름학기',
  '4': '겨울학기',
};

/** 학기별 계획 선택 상태와 계획 편집 동작.
 *  계획 데이터 자체는 Data.semesterPlans가 소유하고 여기서는
 *  선택 학기 파생·기준 자료 불일치 판정·직렬화된 편집 진입만 다룬다. */
export function usePlanState({
  data,
  catalog,
  persist,
  setToast,
}: {
  data: Data;
  catalog: Catalog | null;
  persist: PersistFn;
  setToast: (message: string) => void;
}) {
  const planEditPending = useRef(false);

  const hasLegacyPlan = data.planned.length > 0 || Object.keys(data.plans ?? {}).length > 0;
  const selectedSemester = data.planSemester ?? (hasLegacyPlan ? 'legacy' : (catalog?.semester ?? 'legacy'));
  const storedPlan = data.semesterPlans?.[selectedSemester];
  const sourceMismatch = !!storedPlan && !!catalog && storedPlan.sourceSemester !== catalog.semester;
  const selectedIds = selectedSemester === 'legacy' ? data.planned : (storedPlan?.planned ?? []);
  const selectedScenarios = selectedSemester === 'legacy' ? (data.plans ?? {}) : (storedPlan?.plans ?? {});
  const visibleIds = sourceMismatch ? [] : selectedIds;
  const planData = { ...data, planned: visibleIds, plans: sourceMismatch ? {} : selectedScenarios };
  const planYears = Number(catalog?.semester.slice(0, 4)) || new Date().getFullYear();
  const semesterOptions = [...new Set([
    ...Array.from({ length: 7 }, (_, i) => [1, 2, 3, 4].map((half) => `${planYears - 2 + i}-${half}`)).flat(),
    ...Object.keys(data.semesterPlans ?? {}),
    ...(selectedSemester === 'legacy' ? [] : [selectedSemester]),
  ])].sort();
  // 학년도·학기 칩 선택기 — YYYY-N 형식만 분해한다 (legacy는 별도 칩)
  const semesterParts = semesterOptions.filter((s) => /^\d{4}-[1-4]$/.test(s));
  const semesterYears = [...new Set(semesterParts.map((s) => s.slice(0, 4)))];
  const semesterTerms = [...new Set(semesterParts.map((s) => s.slice(5)))];
  const planSelYear = selectedSemester === 'legacy' ? null : selectedSemester.slice(0, 4);
  const planSelTerm = selectedSemester === 'legacy' ? null : selectedSemester.slice(5);

  function updatePlan(ids: string[], scenarios = selectedScenarios) {
    if (selectedSemester === 'legacy') return { ...data, planSemester: selectedSemester, planned: ids, plans: scenarios };
    if (!catalog || sourceMismatch) return null;
    return { ...data, planSemester: selectedSemester, semesterPlans: { ...data.semesterPlans, [selectedSemester]: { sourceSemester: catalog.semester, planned: ids, plans: scenarios } } };
  }

  async function runPlanEdit(action: () => Promise<boolean>): Promise<boolean> {
    if (planEditPending.current) {
      setToast('계획을 저장하고 있습니다. 잠시 후 다시 시도해 주세요.');
      return false;
    }
    planEditPending.current = true;
    try { return await action(); } finally { planEditPending.current = false; }
  }

  async function plan(id: string): Promise<boolean> {
    return runPlanEdit(async () => {
      const next = updatePlan(selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]);
      if (!next) { setToast('이 계획의 기준 자료를 불러온 뒤 수정할 수 있습니다.'); return false; }
      return persist(
        next,
        '개인 학기 계획을 변경했습니다. 공식 수강신청과는 별개입니다.',
      );
    });
  }

  async function swapPlan(fromId: string, toId: string): Promise<boolean> {
    return runPlanEdit(async () => {
      if (!selectedIds.includes(fromId)) return false;
      const next = updatePlan(selectedIds.filter((x) => x !== fromId && x !== toId).concat(toId));
      if (!next) return false;
      return persist(
        next,
        '',
      );
    });
  }

  // 시간표 시나리오 — 현재 planned를 슬롯에 저장/복원한다
  async function saveScenario(key: string): Promise<boolean> {
    return runPlanEdit(async () => {
      const next = updatePlan(selectedIds, { ...selectedScenarios, [key]: [...selectedIds] });
      if (!next) return false;
      return persist(
        next,
        `안 ${key}에 현재 시간표를 저장했습니다.`,
      );
    });
  }

  async function loadScenario(key: string): Promise<boolean> {
    return runPlanEdit(async () => {
      const ids = selectedScenarios[key];
      if (!ids) return false;
      const next = updatePlan(ids);
      if (!next) return false;
      return persist(
        next,
        `안 ${key}를 불러왔습니다. 공식 수강신청과는 별개입니다.`,
      );
    });
  }

  async function deleteScenario(key: string): Promise<boolean> {
    return runPlanEdit(async () => {
      const plans = { ...selectedScenarios };
      delete plans[key];
      const next = updatePlan(selectedIds, plans);
      return next ? persist(next, `안 ${key}를 삭제했습니다.`) : false;
    });
  }

  return {
    hasLegacyPlan,
    selectedSemester,
    storedPlan,
    sourceMismatch,
    planData,
    visibleIds,
    semesterYears,
    semesterTerms,
    planSelYear,
    planSelTerm,
    runPlanEdit,
    plan,
    swapPlan,
    saveScenario,
    loadScenario,
    deleteScenario,
  };
}
