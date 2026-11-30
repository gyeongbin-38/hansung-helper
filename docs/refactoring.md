# 리팩토링 감사와 로드맵

2026-11-30 감사. 코드베이스 약 32,700행(TS/TSX) + CSS. 정량 측정에
근거한 우선순위 — 완료 항목은 체크한다.

## 측정 결과

### 파일 집중도 (800행+ 14개 파일)

| 파일 | 행 | 성격 |
|---|---|---|
| app/styles/learning.css | 3,943→해소 | **피처 분할 완료** — 7개 파일(최대 timetable 866) |
| app/styles/home.css | 1,982→1,076 | **purge·중복 제거 완료** |
| app/styles/shell.css | 1,814→1,753 | **purge 완료** |
| app/page.tsx | 1,483→695 | **분해 완료** — 조합 루트로 축소 |
| app/sections/lms.tsx | 1,480 | 수업·과제 섹션 |
| app/sections/graduation.tsx | 1,459→1,284 | 졸업 섹션 — 계산 훅 추출 완료 |
| app/sections/timetable.tsx | 1,325 | 시간표 섹션 |
| app/sections/home.tsx | 1,205→1,095 | 홈 섹션 — IA 개편으로 축소 |
| app/sections/community.tsx | 1,186 | 커뮤니티 섹션 |
| app/styles/auth.css | 1,193→1,045 | **purge 완료** |
| lib/server/info.ts | 1,143 | 종합정보 파서군 |

### 중복 (측정됨, 미해소)

- 검증 헬퍼 `text()` 4개 파일 반복 (demo-storage/activities/community/schedule)
- `u8b64`(native-push/webpush), `catGroup`·`deptMatches`(catalog/
  timetable-recommendations), `cellText`(dept-rules/lms), `semIdx`
  (curriculum/graduation), `TaskRow`(lms/lms-tasks), `readBody`(route 2곳)
- 크로스파일 6행+ 중복 블록 5그룹 — graduation-track↔semester-plan,
  graduation-workspace↔graduation 등

### Dead CSS — 1차 해소 완료

926개 정의 클래스 중 참조 없는 109개 후보를 탐지, 동적 생성 클래스
(`cb0~4`, `cm0~4`, `band-*`, `gm-*`, `credit-segment-*`, `is-*` 등 템플릿
결합)을 제외한 **확정 dead 60+ 클래스의 149개 규칙을 제거했다**
(약 700행). 선택자 의미론 적용: `:not()` 밖 양의 위치에 dead 클래스가
있으면 그 선택자는 절대 매칭 불가. 검증: 매트릭스 72/72 + 7개 섹션
시각 QA 무결.

인덱스 결합 클래스의 미사용 인덱스 질문은 후속 라운드에서 해소됐다 —
캡처 마크업의 실제 클래스 토큰 열거(렌더링 데이터 오라클)로 `cb*`는
`course-block`과 함께 완전히 죽은 것, `cm0~cm4`는 5개 인덱스 모두 활성임이
확정됐다. cb는 dead 정리에서 제거 완료.

## 로드맵 (우선순위순)

### 1. page.tsx 분해 — 완료 (1,483→695행)
순수 모듈 2개(`account-data.ts` 계정 병합·체험 검증, `routing.ts` 해시
라우터)와 상태 훅 7개(`use-session-data`·`use-collect-status`·
`use-extension-bridge`·`use-school-auto-refresh`·`use-push-notifications`·
`use-plan-state`·`use-pain-survey`)로 분리, page.tsx는 훅→섹션 연결만
남긴 조합 루트. `PlanSemesterPicker`는 `app/sections/`로 이동.
검증: tsc·oxlint 0, 매트릭스 72/72, e2e 6/6, 빌드.
남은 후속: 신규 순수 함수의 단위 테스트는 `app/sections/data.ts`의
lucide-react 의존과 `@/` 별칭이 node 테스트 러너에서 안 풀려 보류 —
e2e가 체험 데이터 경로를 커버하며, 레이어링 정리 후 추가한다.

### 2. 검증 헬퍼 통합 — 완료
바이트 동일 사본만 통합했다: HTML 평문화 `text()`(activities/schedule)는
`stripHtmlText`로 `lib/data/html.ts`에, `u8b64`(native-push/webpush)는
`bytesToBase64Url`로 `lib/server/base64url.ts`에. 통합 지점에서 CodeQL
지적(fixpoint 스크립트 제거·단일 패스 엔티티 디코딩)도 함께 수정.
`catGroup`·`deptMatches`·`semIdx`·`cellText`는 이름만 같고 의미가 다른
별개 함수로 확인돼 합치지 않는다. node 테스트 러너는 상대 import에
`.ts` 확장자가 필요하고, vm 로더 하네스(tests/push.test.mjs)는 신규
모듈을 imports 맵에 등록해야 한다.

### 3. 섹션 메가 컴포넌트 분해 — graduation 1차 완료, JSX 추가 분할은 보류
graduation.tsx(1,459→1,283)는 계산 계층 전체를 `useGraduationModel`
훅(238행)으로 추출 — JSX 미변경, 추출 충실성은 diff 대조로 증명.

JSX 본체 추가 분할 검토 결론(2026-12): **보류**. 근거 — ① 위험한 부분(상태·
계산 로직)은 이미 훅으로 추출됐고 남은 JSX는 대부분 선언적 렌더 트리라
크기 대비 복잡도가 낮다 ② CSS와 달리 JSX 분할에는 상호작용 정합성을
증명할 오라클이 없다 — 계산 스타일/마크업 캡처는 정적 렌더만 검증하고
state·effect·memo 결선은 커버하지 못한다 ③ 사용자 가치가 없는 순수
구조 개선인데 라운드당 비용이 크다. 재개 조건: 해당 섹션에 기능 개발이
활발해져 편집 충돌이 실제로 발생하거나, 파일이 더 커질 때. 현재 크기:
lms 1,480 / timetable 1,325 / graduation 1,284 / community 1,186 /
home 1,095.

### 4. CSS 구조 정리 — 캐스케이드 중복 제거 완료
learning.css(3,939→3,588행)의 동일 (선택자, 미디어 컨텍스트) 중복 규칙
62그룹을 postcss 정밀 파싱으로 마지막 위치 규칙 하나에 통합(64개 중복 규칙
제거, 프로퍼티 단위 important/순서 캐스케이드 의미 유지). 반복 리디자인이
파일 끝에 덧붙으면서 생긴 2~3중 정의(일부 7중)가 원인이었다 — 첫 사본을
고쳐도 반영되지 않는 잠재 버그 온상이었다.

검증은 정적 분석이 아니라 **실측**으로: 머지 전후 계산 스타일 전수 비교
(7개 섹션 × 데스크톱·모바일 × 전 요소 × 전 프로퍼티 ≈ 870만 건)에서
유일한 차이 `.cal-head-actions`의 모바일 justify-content를 잡아냈다 — 머지가
데스크톱 규칙을 미디어 블록 뒤로 이동시키면서 생긴 인터리빙 교란. 모바일
재정의를 병합 규칙 뒤에 명시 배치해 0 diff 달성. 인터랙션 상태 선택자
4건(`:disabled`·`.drop-over`)은 별도 정적 검토로 인터리빙 없음 확인.

home.css도 같은 절차로 완료(1,378→1,076행). 동일 (선택자, 컨텍스트) 중복
59그룹 — IA 개편 전 서랍/하단 그리드 시대의 리디자인 덧붙임이 원인. 검증은
8개 섹션(알림함 추가) × 데스크톱·모바일 전수 비교 ≈ 898만 건에서 첫 패스
0 diff — 부분 중복 9건의 고유 프로퍼티 전방 이동이 인터리빙을 일으키지
않았다. 전체 13개 스타일시트 스캔에서 잔여 중복 그룹 0.

dead 클래스 정리 완료(learning.css·globals.css·progress.css -356행,
60규칙·68선택자). 구 시간표/캘린더/LMS 디자인 잔재(week-row·course-block·
tt-canvas·mini-art·today-strip 등)와 IA 개편 미스 잔재(.stat strong —
font-family 리스트 멤버십만 남아 있던)를 제거. 선택자 리스트 일부만 죽은
경우는 죽은 선택자만 제거. 검증은 계산 스타일 전수 비교 ≈ 868만 건 0 diff.
**교훈 — 정적 참조 검색의 두 함정**: ① grep 결과 max_results 잘림을 완전한
결과로 오인(builder-sum 오삭제) ② 'course-mark cm' + (i % 5) 같은
리터럴 임베드 연결 생성 패턴 미스(cm0-4 오삭제). 둘 다 계산 스타일 하니스가
잡아냈고, 캡처 마크업의 실제 클래스 토큰 열거가 권위 있는 생존 판정
오라클이 된다 — 정적 분석은 보조로만 쓸 것.

learning.css(3,265행) 피처 분할 완료 — learning-base(529)·learning(270)·
activities(269)·courses(194)·timetable(866)·cosmos(501)·calendar(605).
파일은 베이스/비주얼 2층 캐스케이드 아키텍처였다: 전역적으로 베이스가
비주얼보다 앞서는 순서가 로드베어링. 첫 패스는 피처 귀속만 했다가 모바일
2건 회귀(.builder-list max-height, .lms-band 패딩 — 베이스 미디어 재정의와
비주얼 데스크톱 규칙의 상대 순서 뒤집힘)를 오라클이 포착. 수정은 베이스
레이어 전체를 learning-base.css로 분리해 최선두 임포트 — 원본의
"베이스 전체 → 비주얼 전체" 순서를 구조적으로 보존. 비주얼 파일 순서는
교차 결합 제약(cosmos < learning < calendar)을 만족하는 원본 준수 순서.
검증: 선언 multiset 1,581건 무손실 + 계산 스타일 ≈868만 건 0 diff.
남은 것: 없음 — 로드맵 4 완결.

### 5. 크로스파일 중복 블록 5그룹 — 1차(소속 트랙 해석) 완료
graduation-track↔semester-plan 등 복사된 렌더 블록을 공용 컴포넌트로.
실제 의미가 다른 복사인지 확인부터 — 이름이 같아도 맥락이 다르면 합치지
않는다.

진행된 것: 소속 트랙 해석(myTracks/isMyTrack/그룹 필터)이 graduation-track에
인라인·useRequiredMissing에 변형본으로 있었고 홈 요약이 세 번째 사본이 될
뻔했다 — `resolveStudentTracks`를 curriculum.ts에 두고 지도·홈이 공유한다.
입학연도 교육과정 로딩 체인은 catalog.ts의 `useMyCurriculum`으로 묶었다.

후속 정합화 완료: useRequiredMissing의 인라인 판정(우선순위가 미묘하게 다른
변형본 — info.track 우선·tracks 배열 첫 항목만 사용·단일 트랙 폴백 없음)을
제거하고 missingRequiredCodeSet/Siblings가 resolveStudentTracks의 그룹 필터
결과를 직접 받도록 API를 바꿨다. 판정 로직은 이제 resolveStudentTracks 한
곳에만 있다. 의도된 동작 변화 2건: ① 트랙이 하나뿐인 학부는 미지정이라도
'졸업 필수' 배지가 표시된다(지도 로드맵과 같은 간주) ② 수집 트랙 배열이
단일 값보다 우선하고 복수 트랙을 모두 반영한다.

필터 로직 통합 완료로 이 항목 종결: courses↔timetable의 요일·시간대 슬롯
필터(13행 바이트 동일 중복 — 오전 <720분·오후 720~1079·저녁 ≥1080 경계값
두 곳 관리 위험)와 카테고리 필터(catMatch)를 sections/catalog.ts로 추출.
courses의 '졸업 필수' 특례는 호출층에 남긴다. 잔여 탐지 항목은 전수 검토
완료 — readBody 2종·TaskRow 2종은 이름만 같고 스키마/시그니처가 다른 별개
함수, route.ts 쌍들은 import 블록·D1 바인딩 보일러플레이트라 통합 대상
아님. 검증: 계산 스타일·마크업 전수 비교 0 diff(필터 결과 렌더 동치).

후속 레이어링 정리: catGroup·catMatch·slotDayBandMatch·deptMatches·
deptPoolOf를 sections/catalog.ts(React 훅 레이어)에서 lib/data/catalog.ts
(순수 데이터 레이어)로 이동 — 순수 함수가 React 파일에 있던 분류 오류
해소. 덤으로 node 테스트 러너의 단위 테스트가 가능해져 경계값(시간대
720/1080, 요일 결합, 빈 문자열 엣지) 케이스를 확보. 의미론 후속 조사 결론:
'기타' 필터는 quirk가 아니라 의도된 설계 — UI 선택지(전체·전필·전선·
교양·일반·기타)에 '전기'가 없고 catMatch의 docstring대로 "넓은 그룹 밖"
잔여 버킷이며, 2026-2 카탈로그 862과목 전수 조사 결과 8개 원본 이수구분
(전선 472·전필 216·전기 79·일선 36·교필 16·선필교 16·일교 16·MD전선 11)
모두 4그룹에 매핑돼 커버리지 공백 없음. 라벨링 UX(전기과목을 찾는 학생이
'기타'를 눌러야 함)는 제품 판단 사항으로 남긴다. deptMatches의 빈 문자열
매칭 처리는 timetable-recommendations의 동명 함수와 다른 축임을 테스트로
문서화.

## 원칙

- 한 라운드에 한 종류만 — 리팩토링과 기능 변경을 섞지 않는다
- 매트릭스 72 + e2e + 시각 QA 통과 없이 머지하지 않는다
- 동작 변경 없음을 diff로 증명 가능한 단위로 자른다
