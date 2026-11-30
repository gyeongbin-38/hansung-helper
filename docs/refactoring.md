# 리팩토링 감사와 로드맵

2026-11-30 감사. 코드베이스 약 32,700행(TS/TSX) + CSS. 정량 측정에
근거한 우선순위 — 완료 항목은 체크한다.

## 측정 결과

### 파일 집중도 (800행+ 14개 파일)

| 파일 | 행 | 성격 |
|---|---|---|
| app/styles/learning.css | 3,943→3,938 | LMS·시간표 스타일 — 반복 미디어 블록 |
| app/styles/home.css | 1,982→1,561 | **purge 완료** |
| app/styles/shell.css | 1,814→1,753 | **purge 완료** |
| app/page.tsx | 1,483 | 라우팅+상태 오케스트레이션 god component |
| app/sections/lms.tsx | 1,480 | 수업·과제 섹션 |
| app/sections/graduation.tsx | 1,459 | 졸업 섹션 |
| app/sections/timetable.tsx | 1,325 | 시간표 섹션 |
| app/sections/home.tsx | 1,205 | 홈 섹션 |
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

남은 것: 인덱스 결합 클래스의 규칙 중 실제 미사용 인덱스(예: cb3~cb4가
실제로 쓰이는 최대 인덱스보다 큰 경우) — 렌더링 데이터 분석이 필요해
보류.

## 로드맵 (우선순위순)

### 1. page.tsx 분해 — 최우선 구조 개선
라우팅·데이터 오케스트레이션·섹션 연결·알림 패널이 한 파일에 있다.
방향: 해시 라우터를 `app/router.ts`로, 계정/데모 상태를 `app/session-state.ts`
훅으로 분리하고 page.tsx는 조립만 남긴다. 섹션별 lazy 경계는 이미
SectionBoundary가 있어 분리 후 코드 스플리팅 여지도 생긴다.
위험: 전체 화면 전환 회귀 — e2e journey 매트릭스가 커버. 2~3 라운드
분할 권장(라우터 → 상태 훅 → 조립 정리).

### 2. 검증 헬퍼 통합
`text()` 등 소형 중복을 `lib/data/validate.ts`로 통합. 기계적이나 diff가
넓게 퍼진다 — page.tsx 분해 후에 하면 충돌이 적다.

### 3. 섹션 메가 컴포넌트 분해
lms.tsx(1480)·graduation.tsx(1459)·timetable.tsx(1325)는 이미 일부가
분리돼 있다(lms-tasks/lms-overview/graduation-track/graduation-workspace).
나머지 본체를 탭/카드 단위로 추가 분리. 각 섹션 1라운드씩.

### 4. CSS 구조 정리
learning.css(3,938)는 미디어 쿼리 반복 블록이 많다 — 컴포넌트별 파일
분할 + 공통 반응형 패턴 통합. dead 인덱스 클래스 정리 포함.

### 5. 크로스파일 중복 블록 5그룹
graduation-track↔semester-plan 등 복사된 렌더 블록을 공용 컴포넌트로.
실제 의미가 다른 복사인지 확인부터 — 이름이 같아도 맥락이 다르면 합치지
않는다.

## 원칙

- 한 라운드에 한 종류만 — 리팩토링과 기능 변경을 섞지 않는다
- 매트릭스 72 + e2e + 시각 QA 통과 없이 머지하지 않는다
- 동작 변경 없음을 diff로 증명 가능한 단위로 자른다
