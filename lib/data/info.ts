/**
 * 종합정보시스템(info.hansung.ac.kr) 수집 스냅샷 — 로그인 시 서버가
 * 학교 세션으로 이수 내역·비교과 포인트·졸업가사정표·학적 요약을
 * 읽어온 결과물. 계정 snapshot.infoData에 저장되며 profile에는
 * 들어가지 않는다(서버 작성 전용 — 클라이언트가 생성할 수 없다).
 */
export type InfoCourse = {
  /** 과목코드 — 없으면 '미확인' */
  code: string;
  name: string;
  /** 앱 이수구분 어휘로 정규화된 값 (전필/전선/교필/일교/일선/…) */
  category: string;
  credits: number;
  /** '2024-1' 형태의 수강 학기 — 파싱 실패 시 없음 */
  semester?: string;
  /** 성적 등급 원문 (A+ 등) — 참고용 */
  grade?: string;
  /** 학교 성적표에 영역이 명시된 경우에만 보존 */
  area?: string;
};

/** 졸업요건 표 — 제목과 셀 병합 정보까지 원형 보존 */
export type InfoRequirementCell = { text: string; colspan: number; rowspan: number; header: boolean };
export type InfoRequirementTable = { heading: string; rows: InfoRequirementCell[][] };

/** 졸업가사정표 행 — 구분/기준/취득/판정 원문 (숫자 강제 변환 없음) */
export type InfoAuditRow = {
  area: string;
  required: string;
  earned: string;
  verdict: string;
};

/** 학기별 성적 요약 — 성적조회(학기별) 페이지에서 수집한다. */
export type InfoSemester = {
  /** '2026-1' 형태 */
  semester: string;
  /** 신청학점 */
  applied?: number;
  /** 취득학점 */
  earned?: number;
  /** 평점총계 */
  totalScore?: number;
  /** 평균평점 */
  gpa?: number;
  /** 백분위점수 */
  percentile?: number;
  /** 해당 학기 이수 과목 */
  courses: InfoCourse[];
};

/** 학적 요약 — 학년·재학상태·트랙·입학일 */
export type InfoAcademic = {
  grade?: number;
  status?: string;
  tracks?: string[];
  admissionDate?: string;
};

/** 누적 이수구분별 취득학점 (기초·토대·전필·전선·일선 등) */
export type InfoCreditCategory = {
  label: string;
  credits: number;
};

export type InfoSnapshot = {
  source: 'info-hansung';
  fetchedAt: string;
  /** 학적 정보 — 있으면 프로필 빈칸 채움에 사용 */
  name?: string;
  dept?: string;
  admitYear?: number;
  /** 누적 취득학점 총계 */
  credits?: number;
  /** 비교과 포인트 총점 */
  points?: number;
  /** 누적 평점 (있으면) */
  gpa?: number;
  /** 성적 페이지에서 평점을 확인한 시각 라벨 */
  gpaVerifiedAt?: string;
  /** 학적 트랙 — 단일 값 또는 복수 트랙 */
  track?: string;
  tracks?: string[];
  /** 이수 완료 과목 (누적 성적 조회 페이지) */
  completed: InfoCourse[];
  /** 미이수(F 등) 과목 — 이수 목록과 분리 보존 */
  failedCourses?: InfoCourse[];
  /** 졸업요건 표 — 학교 기준 원형 */
  requirements?: InfoRequirementTable[];
  /** 학적 요약 — 학년·재학상태·트랙·입학일 */
  academic?: InfoAcademic;
  /** 학기별 성적 요약 + 과목 (성적조회 학기별 페이지) */
  semesters?: InfoSemester[];
  /** 누적 이수구분별 취득학점 */
  creditCategories?: InfoCreditCategory[];
  /** 졸업가사정표 행 — 학교 기준 자체를 보여주는 참고표 */
  audit?: InfoAuditRow[];
  /** 이전 수집 대비 바뀐 지표 라벨 — '취득학점'|'평점'|'이수 과목 수'|'수집 시작'.
   *  첫 수집이거나 변동 없으면 없음. 알림 1회 표시 트리거로 사용 */
  changed?: string[];
  /** 수집 진단 — 어떤 메뉴를 찾았고 각 페이지가 파싱됐는지.
   *  실계정 첫 수집 때 실제 메뉴 구조를 알려주는 계측이다. */
  diag?: {
    menu: { label: string; path: string }[];
    pages: { slot: string; path: string; ok: boolean; reason?: InfoPageFailure }[];
  };
};

export type InfoPageFailure = 'session-expired' | 'upstream' | 'structure' | 'missing' | 'unconfirmed';
const infoPageFailures: readonly string[] = ['session-expired', 'upstream', 'structure', 'missing', 'unconfirmed'];

/** 학교 이수구분 원문 → 앱 카테고리 어휘 (gradGroup 입력으로 바로 쓰인다) */
export function infoCategory(raw: string): string {
  const s = raw.replace(/\s+/g, '');
  if (/전공?필수|전필|계필/.test(s)) return '전필';
  if (/전공?선택|전선|MD전선/.test(s)) return '전선';
  if (/전공?기초|전기/.test(s)) return '전기';
  if (/선필교|선택필수교양|교양선택필수/.test(s)) return '선필교';
  if (/교양?필수|필수교양|교필/.test(s)) return '교필';
  if (/교양?선택|교선|일반?교양|일교/.test(s)) return '일교';
  if (/일반?선택|자유?선택|일선|자선/.test(s)) return '일선';
  // 모르는 구분은 원문 유지 — gradGroup이 '기타'로 보내고 화면엔 원문이 보인다
  return raw.trim().slice(0, 20);
}

const isCourse = (v: unknown): v is InfoCourse =>
  !!v &&
  typeof v === 'object' &&
  typeof (v as InfoCourse).code === 'string' &&
  (v as InfoCourse).code.length <= 30 &&
  typeof (v as InfoCourse).name === 'string' &&
  (v as InfoCourse).name.length <= 100 &&
  typeof (v as InfoCourse).category === 'string' &&
  (v as InfoCourse).category.length <= 20 &&
  typeof (v as InfoCourse).credits === 'number' &&
  (v as InfoCourse).credits >= 0 &&
  (v as InfoCourse).credits <= 20;

/** 스냅샷 → 클라이언트 수화용 형식 검증. diag는 신뢰 경계 밖 데이터라 제거하지 않고
 *  필드만 제한한다 — 수집 품질 확인용이다. */
export function validateInfo(v: unknown): InfoSnapshot | null {
  if (!v || typeof v !== 'object') return null;
  const s = v as Partial<InfoSnapshot>;
  if (s.source !== 'info-hansung' || typeof s.fetchedAt !== 'string')
    return null;
  const num = (x: unknown, max: number) =>
    typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= max
      ? x
      : undefined;
  const str = (x: unknown, max: number) =>
    typeof x === 'string' && x.length <= max && x.trim()
      ? x.trim()
      : undefined;
  const course = (c: InfoCourse) => ({
    code: c.code,
    name: c.name,
    category: c.category,
    credits: c.credits,
    semester: str(c.semester, 10),
    grade: str(c.grade, 10),
    area: str(c.area, 80),
  });
  const semesters = Array.isArray(s.semesters)
    ? s.semesters
        .flatMap((sem): InfoSemester[] => {
          if (!sem || typeof sem !== 'object') return [];
          const code = str((sem as InfoSemester).semester, 10);
          if (!code) return [];
          return [{
            semester: code,
            applied: num((sem as InfoSemester).applied, 300),
            earned: num((sem as InfoSemester).earned, 300),
            totalScore: num((sem as InfoSemester).totalScore, 1000),
            gpa: num((sem as InfoSemester).gpa, 10),
            percentile: num((sem as InfoSemester).percentile, 100),
            courses: Array.isArray((sem as InfoSemester).courses)
              ? (sem as InfoSemester).courses
                  .filter(isCourse)
                  .slice(0, 60)
                  .map(course)
              : [],
          }];
        })
        .slice(0, 20)
    : undefined;
  const academic =
    s.academic && typeof s.academic === 'object'
      ? {
          grade: num(s.academic.grade, 10),
          status: str(s.academic.status, 20),
          tracks: Array.isArray(s.academic.tracks)
            ? s.academic.tracks
                .filter((t): t is string => typeof t === 'string' && !!t.trim())
                .map((t) => t.trim().slice(0, 40))
                .slice(0, 4)
            : undefined,
          admissionDate: str(s.academic.admissionDate, 20),
        }
      : undefined;
  const creditCategories = Array.isArray(s.creditCategories)
    ? s.creditCategories
        .flatMap((c): InfoCreditCategory[] => {
          if (!c || typeof c !== 'object') return [];
          const label = str((c as InfoCreditCategory).label, 40);
          const credits = num((c as InfoCreditCategory).credits, 300);
          return label && credits !== undefined ? [{ label, credits }] : [];
        })
        .slice(0, 30)
    : undefined;
  return {
    source: 'info-hansung',
    fetchedAt: s.fetchedAt,
    name: str(s.name, 30),
    dept: str(s.dept, 80),
    admitYear: num(s.admitYear, 2100),
    credits: num(s.credits, 300),
    points: num(s.points, 10000),
    gpa: num(s.gpa, 10),
    gpaVerifiedAt: str(s.gpaVerifiedAt, 40),
    track: str(s.track, 80),
    tracks: Array.isArray(s.tracks)
      ? s.tracks
          .filter((v): v is string => typeof v === 'string' && !!v.trim() && v.length <= 80)
          .slice(0, 3)
      : undefined,
    completed: Array.isArray(s.completed)
      ? s.completed.filter(isCourse).slice(0, 300).map(course)
      : [],
    failedCourses: Array.isArray(s.failedCourses)
      ? s.failedCourses.filter(isCourse).slice(0, 300).map(course)
      : undefined,
    requirements: Array.isArray(s.requirements)
      ? s.requirements
          .flatMap((t): InfoRequirementTable[] => {
            if (!t || typeof t !== 'object' || typeof (t as InfoRequirementTable).heading !== 'string' || !Array.isArray((t as InfoRequirementTable).rows)) return [];
            const rows = (t as InfoRequirementTable).rows
              .filter(Array.isArray)
              .slice(0, 80)
              .map((row) =>
                row.slice(0, 20).flatMap((c): InfoRequirementCell[] => {
                  if (!c || typeof c !== 'object' || typeof (c as InfoRequirementCell).text !== 'string') return [];
                  const span = (v: unknown) =>
                    typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 20 ? v : 1;
                  return [{
                    text: (c as InfoRequirementCell).text.slice(0, 200),
                    colspan: span((c as InfoRequirementCell).colspan),
                    rowspan: span((c as InfoRequirementCell).rowspan),
                    header: (c as InfoRequirementCell).header === true,
                  }];
                }),
              );
            return [{ heading: (t as InfoRequirementTable).heading.slice(0, 120), rows }];
          })
          .slice(0, 12)
      : undefined,
    academic,
    semesters,
    creditCategories,
    changed: Array.isArray(s.changed)
      ? s.changed
          .filter((c): c is string => typeof c === 'string')
          .slice(0, 10)
      : undefined,
    audit: Array.isArray(s.audit)
      ? s.audit
          .filter(
            (r): r is InfoAuditRow =>
              !!r &&
              typeof r === 'object' &&
              typeof r.area === 'string' &&
              typeof r.required === 'string' &&
              typeof r.earned === 'string' &&
              typeof r.verdict === 'string',
          )
          .slice(0, 40)
      : undefined,
    diag:
      s.diag && typeof s.diag === 'object'
        ? {
            menu: Array.isArray(s.diag.menu)
              ? s.diag.menu
                  .filter(
                    (m): m is { label: string; path: string } =>
                      !!m &&
                      typeof m === 'object' &&
                      typeof m.label === 'string' &&
                      typeof m.path === 'string',
                  )
                  .slice(0, 80)
              : [],
            pages: Array.isArray(s.diag.pages)
              ? s.diag.pages
                  .filter(
                    (p): p is { slot: string; path: string; ok: boolean } =>
                      !!p &&
                      typeof p === 'object' &&
                      typeof p.slot === 'string' &&
                      typeof p.path === 'string' &&
                      typeof p.ok === 'boolean',
                  )
                  .slice(0, 20)
                  .map((p) => ({
                    slot: p.slot, path: p.path, ok: p.ok,
                    ...(!p.ok && infoPageFailures.includes((p as { reason?: string }).reason ?? '')
                      ? { reason: (p as { reason?: InfoPageFailure }).reason }
                      : {}),
                  }))
              : [],
          }
        : undefined,
  };
}

export type MergedCourse = {
  code: string;
  name: string;
  category: string;
  credits: number;
  /** 'info' = 종합정보 수집본, 'manual' = 사용자 직접 입력 */
  src: 'info' | 'manual';
  semester?: string;
  /** 성적 등급 원문 — 수집본에만 있을 수 있다 */
  grade?: string;
  area?: string;
};

/** 부분 수집 병합 — diag.pages에서 fetch가 확인된(ok) 슬롯만 새 값을 믿고,
 *  못 가져온 슬롯은 이전 스냅샷 값을 유지한다. 학교 세션은 계정당 하나라
 *  다른 기기 로그인이 수집 도중 세션을 끊을 수 있다 — 그때 페이지가 200으로
 *  돌아와도 로그인 프레임셋이라 메뉴·슬롯이 통째로 비는데, 이전 데이터를
 *  덮어쓰지 않게 하는 안전장치다. fetchedAt·diag는 항상 이번 수집본을 쓴다. */
export function mergeInfoSnapshot(
  prev: InfoSnapshot | undefined,
  next: InfoSnapshot,
): InfoSnapshot {
  if (!prev) return next;
  const ok = (slot: string) =>
    next.diag?.pages.some((p) => p.slot === slot && p.ok) ?? false;
  const gradesOk = ok('grades');
  const semesterOk = ok('semesterGrades');
  const academicOk = ok('academic');
  const semesterCompleted = next.semesters?.flatMap((s) => s.courses) ?? [];
  const gradesUnconfirmed =
    next.diag?.pages.some((p) => p.slot === 'grades' && p.reason === 'unconfirmed') ?? false;
  const failedCourses = gradesOk
    ? next.failedCourses
    : gradesUnconfirmed
      ? [...(prev.failedCourses ?? []), ...(next.failedCourses ?? [])].filter(
          (course, index, all) =>
            all.findIndex(
              (candidate) =>
                candidate.code === course.code &&
                candidate.name === course.name &&
                candidate.semester === course.semester,
            ) === index,
        )
      : prev.failedCourses;
  return {
    ...next,
    name: next.name ?? prev.name,
    dept: next.dept ?? prev.dept,
    admitYear: next.admitYear ?? prev.admitYear,
    credits: gradesOk ? (next.credits ?? prev.credits) : prev.credits,
    gpa: gradesOk ? (next.gpa ?? prev.gpa) : prev.gpa,
    gpaVerifiedAt: gradesOk && next.gpa !== undefined ? next.gpaVerifiedAt : prev.gpaVerifiedAt,
    track: next.track ?? prev.track,
    tracks: next.tracks?.length ? next.tracks : prev.tracks,
    completed: gradesOk
      ? next.completed
      : prev.completed.length
        ? prev.completed
        : semesterCompleted,
    failedCourses,
    requirements: ok('requirements') ? (next.requirements ?? prev.requirements) : prev.requirements,
    academic: academicOk ? (next.academic ?? prev.academic) : prev.academic,
    semesters:
      semesterOk && (next.semesters?.length ?? 0) > 0
        ? next.semesters
        : prev.semesters,
    creditCategories:
      semesterOk && (next.creditCategories?.length ?? 0) > 0
        ? next.creditCategories
        : prev.creditCategories,
    points: ok('points') ? (next.points ?? prev.points) : prev.points,
    audit: ok('audit') ? (next.audit ?? prev.audit) : prev.audit,
    changed: next.changed,
  };
}

/** 학기 정보가 없을 때 이수 과목만으로 학기 타임라인을 구성한다.
 *  평점·신청학점은 학교 성적 요약이 없으므로 비워 둔다. */
export function semestersFromCourses(
  courses: (InfoCourse | MergedCourse)[],
): InfoSemester[] {
  const map = new Map<string, InfoSemester>();
  for (const c of courses) {
    if (!c.semester) continue;
    const sem = map.get(c.semester) ?? {
      semester: c.semester,
      courses: [],
      earned: 0,
    };
    sem.courses.push(c as InfoCourse);
    sem.earned = (sem.earned ?? 0) + c.credits;
    map.set(c.semester, sem);
  }
  return [...map.values()].sort((a, b) =>
    b.semester.localeCompare(a.semester),
  );
}

const normKey = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/** 수동 이수 목록 + 수집 목록 병합 — 같은 과목(코드 또는 정규화 이름)이
 *  양쪽에 있으면 수집본을 우선한다. 수동 목록은 절대 수정하지 않는다.
 *  수집본에 성적이 비어 있고 수동 입력에 성적이 있으면 수집본 복사에 채운다. */
export function mergeCompleted(
  manual: { code: string; name: string; category: string; credits: number; grade?: string }[],
  info: InfoCourse[] | undefined,
): MergedCourse[] {
  const out: MergedCourse[] = [];
  const byCode = new Map<string, MergedCourse>();
  const byName = new Map<string, MergedCourse>();
  for (const c of info ?? []) {
    const entry: MergedCourse = { ...c, src: 'info' };
    out.push(entry);
    if (c.code && c.code !== '미확인') byCode.set(c.code, entry);
    byName.set(normKey(c.name), entry);
  }
  for (const c of manual) {
    const codeHit =
      c.code && !c.code.startsWith('수기-') ? byCode.get(c.code) : undefined;
    const hit = codeHit ?? byName.get(normKey(c.name));
    if (hit) {
      if (!hit.grade && c.grade) hit.grade = c.grade;
      continue;
    }
    out.push({ ...c, src: 'manual' });
  }
  return out;
}

/** 수집 낙제 + 수동 낙제 병합 — 같은 과목(코드+이름)이 양쪽에 있으면
 *  수집본을 우선한다. 정렬은 하지 않는다 — 재수강 우선순위 정렬이
 *  필요한 곳(워크스페이스)에서 별도로 적용한다. */
export function mergeFailedCourses(
  infoFailed: { code: string; name: string; grade?: string; semester?: string }[] | undefined,
  manualFailed: { code: string; name: string; grade?: string; semester?: string }[] | undefined,
): { code: string; name: string; grade?: string; semester?: string; src: 'info' | 'manual' }[] {
  const seen = new Set<string>();
  return [
    ...(infoFailed ?? []).map((c) => ({ ...c, src: 'info' as const })),
    ...(manualFailed ?? []).map((c) => ({ ...c, src: 'manual' as const })),
  ].filter((c) => {
    const k = c.code + '|' + c.name;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** Total completed credits, including manually added courses not in the school snapshot. */
export function resolveEarnedCredits(
  courses: Pick<MergedCourse, 'credits' | 'src'>[],
  infoCredits: number | undefined,
  manualCredits: string,
): number | null {
  if (infoCredits !== undefined) {
    return (
      infoCredits +
      courses.reduce(
        (sum, course) => sum + (course.src === 'manual' ? course.credits : 0),
        0,
      )
    );
  }

  const entered = manualCredits.trim();
  if (entered) {
    const value = Number(entered);
    if (Number.isFinite(value) && value >= 0) return value;
  }

  return courses.length
    ? courses.reduce((sum, course) => sum + course.credits, 0)
    : null;
}
