import type { Data } from './data';
import type { Catalog } from '@/lib/data/catalog';
import { SEMESTER_TERM_LABEL } from '../use-plan-state';

type PersistFn = (next: Data, msg?: string, complete?: boolean) => Promise<boolean>;

/** 계획 학기 칩 선택기 — 수강 계획 관련 섹션 상단에 공통으로 붙는다.
 *  계획은 공식 수강신청과 무관한 개인 메모라는 안내를 항상 동행시킨다. */
export function PlanSemesterPicker({
  data,
  catalog,
  hasLegacyPlan,
  selectedSemester,
  storedPlan,
  sourceMismatch,
  semesterYears,
  semesterTerms,
  planSelYear,
  planSelTerm,
  runPlanEdit,
  persist,
}: {
  data: Data;
  catalog: Catalog | null;
  hasLegacyPlan: boolean;
  selectedSemester: string;
  storedPlan: { sourceSemester: string } | undefined;
  sourceMismatch: boolean;
  semesterYears: string[];
  semesterTerms: string[];
  planSelYear: string | null;
  planSelTerm: string | null;
  runPlanEdit: (action: () => Promise<boolean>) => Promise<boolean>;
  persist: PersistFn;
}) {
  return (
    <div className="card pad plan-semester">
      <div className="plan-semester-head">
        <b>계획 학기</b>
        <span className="plan-semester-src">
          {catalog ? `${catalog.semester} 자료 기준` : '강의 자료를 불러오는 중'}
        </span>
      </div>
      <div className="plan-semester-rows" role="radiogroup" aria-label="계획 학기">
        {(hasLegacyPlan || selectedSemester === 'legacy') && (
          <button
            type="button"
            className="plan-semester-chip is-legacy"
            aria-pressed={selectedSemester === 'legacy'}
            onClick={() => void runPlanEdit(() => persist({ ...data, planSemester: 'legacy' }, '계획 학기를 변경했습니다.'))}
          >
            기존 계획
          </button>
        )}
        {semesterYears.map((y) => (
          <button
            type="button"
            key={y}
            className="plan-semester-chip"
            aria-pressed={y === planSelYear}
            onClick={() => void runPlanEdit(() => persist({ ...data, planSemester: `${y}-${planSelTerm ?? catalog?.semester.slice(5) ?? '1'}` }, '계획 학기를 변경했습니다.'))}
          >
            {y}학년도
          </button>
        ))}
      </div>
      <div className="plan-semester-rows" role="radiogroup" aria-label="학기">
        {semesterTerms.map((t) => (
          <button
            type="button"
            key={t}
            className="plan-semester-chip"
            aria-pressed={t === planSelTerm}
            disabled={!planSelYear}
            onClick={() => void runPlanEdit(() => persist({ ...data, planSemester: `${planSelYear}-${t}` }, '계획 학기를 변경했습니다.'))}
          >
            {SEMESTER_TERM_LABEL[t] ?? `${t}학기`}
          </button>
        ))}
      </div>
      <p className="meta">
        선택한 학기의 실제 개설 여부와 시간표는 학교 공지에서 확인하세요.
      </p>
      {sourceMismatch && <p className="form-error">이 계획은 {storedPlan?.sourceSemester} 자료로 저장되어 현재 자료로는 표시하거나 수정할 수 없습니다. 저장된 계획은 보존됩니다.</p>}
      {selectedSemester === 'legacy' && hasLegacyPlan && <p className="meta">기존 계획의 학기와 기준 자료는 확인할 수 없어 미지정으로 보존했습니다.</p>}
    </div>
  );
}
