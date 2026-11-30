'use client';
import { useState, useEffect, useCallback } from 'react';
import { SignIn, type Account } from './account-flow';
import { Logo } from './logo';
import { menus, PAIN_QUESTIONS } from './sections/data';
import type { ExtActivity } from '@/lib/data/activities';
import {
  useCatalog,
  useActivities,
  useSchedule,
  useNow,
} from './sections/catalog';
import {
  Sidebar,
  Topbar,
  MobileTabBar,
  PageHeading,
  AccountBar,
  ToastStack,
  useToasts,
  CookieBanner,
} from './sections/chrome';
import { Home } from './sections/home';
import { Activities } from './sections/activities';
import { CommunitySection } from './sections/community';
import { ProfileSection } from './sections/profile';
import { GraduationWorkspace } from './sections/graduation-workspace';
import { Courses } from './sections/courses';
import { SemesterPlan } from './sections/semester-plan';
import { Timetable } from './sections/timetable';
import { CalendarSection } from './sections/calendar';
import { LmsSection } from './sections/lms';
import { Advisor } from './sections/advisor';
import { Notifications, NotifPanel } from './sections/notifications';
import { deriveNotifs } from '@/lib/data/notifs';
import { currentSemesterStart } from '@/lib/data/lms';
import { ensureSwRegistered } from '@/lib/push-client';
import { applyTheme } from '@/lib/theme';
import { pingAnalytics } from '@/lib/analytics';
import { validateInfo } from '@/lib/data/info';
import { semesterStartTs } from '@/lib/data/catalog';
import { SearchResults } from './sections/search';
import { SectionBoundary } from './sections/error-boundary';
import { InstallHint } from './sections/install-hint';
import { CommandPalette } from './sections/command-palette';
import { SettingsSection } from './sections/settings';
import { SurveyPage } from './sections/survey';
import { SurveyDialog } from './sections/survey-dialog';
import { PlanSemesterPicker } from './sections/plan-semester-picker';
import { useSlowLoading } from './use-slow-loading';
import { useHashRoute } from './routing';
import { useSessionData } from './use-session-data';
import { useCollectStatus } from './use-collect-status';
import { useExtensionBridge } from './use-extension-bridge';
import { useSchoolAutoRefresh } from './use-school-auto-refresh';
import { usePushNotifications } from './use-push-notifications';
import { usePlanState } from './use-plan-state';
import { usePainSurvey } from './use-pain-survey';
import { applyInfo } from './account-data';

export default function App() {
  const { route, go, navigateSilent } = useHashRoute();
  const { items: toasts, push: setToast, dismiss: dismissToast } =
    useToasts();
  // 검색어·필터는 화면 UI 상태 — 체험 데이터 초기화 시 함께 비운다.
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('전체');
  const clearDemoView = useCallback(() => {
    setQuery('');
    setFilter('전체');
  }, []);
  const session = useSessionData({
    go,
    navigateSilent,
    setToast,
    onDemoCleared: clearDemoView,
  });
  const {
    data,
    setData,
    ready,
    account,
    setAccount,
    demo,
    accountError,
    accountGeneration,
    accountRef,
    dataRef,
    allowExtensionImport,
    persist,
    persistRef,
    logout,
    deleteAccount,
    onAuthenticated,
    onDemo,
    exitDemo,
    beginSignInReturn,
    resetDemoData,
    readyRef,
    demoRef,
  } = session;
  const renderedGeneration = accountGeneration.current;
  const [drawer, setDrawer] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  // 데스크톱 사이드바 아이콘 레일 — 로컬 기기 설정으로 영속화
  const [sideCollapsed, setSideCollapsed] = useState(false);
  const { catalog, failed: catalogFailed, retry: retryCatalog } = useCatalog();
  const { snap: actsSnap } = useActivities();
  const { snap: schedSnap } = useSchedule();
  // 벨 배지·패널의 마감 계산도 실제 시각을 따라가도록 주기 갱신
  const notifNow = useNow(30000);
  const collect = useCollectStatus({
    account,
    setAccount,
    setData,
    accountGeneration,
  });
  const { ext, requestLmsRefresh } = useExtensionBridge({
    readyRef,
    accountRef,
    demoRef,
    dataRef,
    allowExtensionImport,
    persistRef,
  });
  useSchoolAutoRefresh({
    ready,
    demo,
    account,
    accountRef,
    accountGeneration,
    setAccount,
    setToast,
  });
  usePushNotifications({
    account,
    data,
    catalog,
    actsSnap,
    persist,
    dataRef,
  });
  const planState = usePlanState({ data, catalog, persist, setToast });
  const {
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
  } = planState;
  const {
    setPainSurvey,
    painStep,
    setPainStep,
    painDraft,
    setPainDraft,
    painDialog,
    openPainSurvey,
  } = usePainSurvey({ ready, account, data, route });
  const slowAccount = useSlowLoading(!ready);
  const {
    lmsPending,
    infoPending,
    pollDelayed,
    retryPoll,
    slowCollect,
    collectStale,
    lmsFailed,
    infoFailed,
  } = collect;

  // 서비스워커는 푸시 구독과 무관하게 등록 — 공개 데이터 오프라인 캐시가 전원에 적용된다
  useEffect(() => {
    ensureSwRegistered();
  }, []);
  // 테마: 저장된 선호를 적용하고, '자동'일 때 OS 다크 전환을 따라간다
  useEffect(() => {
    applyTheme();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => applyTheme();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  // ⌘K / Ctrl+K — 어디서든 커맨드 팔레트를 연다
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  // 익명 방문 집계 — 섹션 전환마다 1뷰. 식별자는 서버에서 일별 HMAC으로
  // 만들어 원본 IP가 저장되지 않는다.
  useEffect(() => {
    pingAnalytics(route.split('/')[0] || 'home');
  }, [route]);
  /* oxlint-disable react/react-compiler -- 브라우저 저장 공간은 클라이언트에서만 읽는다. */
  useEffect(() => {
    try {
      if (localStorage.getItem('hsu-side-collapsed') === '1')
        setSideCollapsed(true);
    } catch {
      /* storage 접근 불가 환경은 접기 상태를 유지하지 않는다 */
    }
  }, []);
  /* oxlint-enable react/react-compiler */
  useEffect(() => {
    try {
      localStorage.setItem(
        'hsu-side-collapsed',
        sideCollapsed ? '1' : '0',
      );
    } catch {
      /* 저장 실패는 무시 — 세션 내 동작은 유지된다 */
    }
  }, [sideCollapsed]);

  /** 사이드바·모바일 탭 이동 — 열린 드로어를 닫는 것까지 한 동작이다. */
  const navigate = useCallback(
    (r: string) => {
      go(r);
      setDrawer(false);
    },
    [go],
  );

  function save(id: string) {
    void persist(
      {
        ...data,
        saved: data.saved.includes(id)
          ? data.saved.filter((x) => x !== id)
          : [...data.saved, id],
      },
      data.saved.includes(id)
        ? '활동 저장을 해제했습니다.'
        : '활동을 저장했습니다.',
    );
  }
  // AI 추천 조건 — 키우고 싶은 역량 선택을 프로필에 저장한다
  function setActGoals(goals: string[]) {
    void persist({ ...data, actGoals: goals }, '추천 조건을 저장했습니다.');
  }
  // 활동 진행 단계 — 본인 확인용 기록(저장됨 이후 신청→참여→수료→포인트)
  function setActStage(id: string, stage: string | null) {
    const actStatus = { ...data.actStatus };
    if (stage) actStatus[id] = stage;
    else delete actStatus[id];
    void persist(
      { ...data, actStatus },
      stage
        ? '활동 단계를 기록했습니다. 본인 확인용입니다.'
        : '활동 단계 기록을 지웠습니다.',
    );
  }
  // 직접 등록 활동 — hsportal 목록에 없는 외부 활동(대외활동·공모전 등)
  function addExtActivity(fields: Omit<ExtActivity, 'id' | 'addedAt'>) {
    const entry: ExtActivity = {
      ...fields,
      id: 'ext-' + Date.now().toString(36),
      addedAt: new Date().toISOString(),
    };
    void persist(
      { ...data, extActivities: [...(data.extActivities ?? []), entry] },
      '직접 등록 활동을 추가했습니다.',
    );
    return entry.id;
  }
  function removeExtActivity(id: string) {
    const actStatus = { ...data.actStatus };
    delete actStatus[id];
    void persist(
      {
        ...data,
        extActivities: (data.extActivities ?? []).filter((x) => x.id !== id),
        saved: data.saved.filter((x) => x !== id),
        actStatus,
      },
      '직접 등록 활동을 삭제했습니다.',
    );
  }

  const surveyOpen = route.split('/')[0] === 'survey';
  const section = surveyOpen ? 'home' : route.split('/')[0],
    detail = route.split('/')[1],
    planned = (catalog?.sections ?? []).filter((s) =>
      visibleIds.includes(s.id),
    );
  const notifBefore =
    (catalog?.semester ? semesterStartTs(catalog.semester) : null) ??
    currentSemesterStart(notifNow);
  const notifItems = deriveNotifs({
    account,
    data,
    planned,
    acts: actsSnap,
    sched: schedSnap,
    now: notifNow,
    before: notifBefore,
  });
  const unread = notifItems.filter(
    (n) => !(data.readIds ?? []).includes(n.id),
  ).length;
  const label =
    (section === 'activities' && detail === 'recommend' ? 'AI에게 추천받기' : menus.find((m) => m[0] === section)?.[1]) ||
    (
      {
        profile: '내 정보',
        settings: '설정',
        notifications: '알림함',
        search: '검색',
        survey: '나를 위한 시작 설문',
      } as Record<string, string>
    )[section] ||
    '상세 정보';

  /** 학교 계정 연결 직후 종합정보를 프로필에 흡수한다 — AI 도우미·LMS 공용. */
  function absorbSchoolAccount(result: Account) {
    if (renderedGeneration !== accountGeneration.current || !accountRef.current) return;
    setAccount(result);
    const info = validateInfo(result.snapshot?.infoData);
    if (info) setData((previous) => applyInfo(previous, info));
  }
  /** 로그인 화면으로 돌아간다 — 현재 경로를 기억해 로그인 후 복귀한다. */
  function requestSignIn() {
    beginSignInReturn(route);
    setPainSurvey(false);
  }
  if (!ready)
    return (
      <div className="auth-page">
        <div className="auth-brand">
          <Logo />
          졸업부기
        </div>
        <p>내 정보를 확인하고 있어요…</p>
        {slowAccount && <p aria-live="polite">서버 응답이 늦어지고 있어요. 잠시만 기다려 주세요.</p>}
      </div>
    );
  if (!account && !demo)
    return (
      <>
        <SignIn
          notice={accountError || undefined}
          onAuthenticated={onAuthenticated}
          onDemo={onDemo}
        />
      </>
    );
  return (
    <div className={'shell' + (sideCollapsed ? ' side-collapsed' : '')}>
      <Sidebar
        section={surveyOpen ? 'survey' : section}
        drawer={drawer}
        go={navigate}
        account={account}
        data={data}
        onExit={() => {
          if (account) void logout();
          else exitDemo();
        }}
        onCloseDrawer={() => setDrawer(false)}
        collapsed={sideCollapsed}
        onToggleCollapse={() => setSideCollapsed((v) => !v)}
      />
      <MobileTabBar
        section={surveyOpen ? 'survey' : section}
        data={data}
        go={navigate}
        onMenu={() => setDrawer(true)}
      />
      <div className="workspace">
        <Topbar
          query={query}
          setQuery={setQuery}
          go={navigate}
          data={data}
          unread={unread}
          onMenu={() => setDrawer(true)}
          onSearch={() => navigate('search')}
          onPalette={() => setPaletteOpen(true)}
          onBell={() => setNotifOpen(true)}
          onExpandSide={
            sideCollapsed ? () => setSideCollapsed(false) : undefined
          }
        />
        <main>
          <PageHeading
            section={section}
            label={section === 'lms' && detail === 'tasks' ? '과제 모아보기' : section === 'graduation' ? ({ requirements: '요건별 충족 현황', completed: '이수한 과목', department: '학과·트랙별 요건' } as Record<string, string>)[detail ?? ''] ?? label : label}
            name={data.name}
          />
          {section !== 'home' && (
            <AccountBar account={account} go={navigate} onConnect={exitDemo} />
          )}
          {['courses', 'timetable', 'semester-plan'].includes(section) && (
            <PlanSemesterPicker
              data={data}
              catalog={catalog}
              hasLegacyPlan={hasLegacyPlan}
              selectedSemester={selectedSemester}
              storedPlan={storedPlan}
              sourceMismatch={sourceMismatch}
              semesterYears={semesterYears}
              semesterTerms={semesterTerms}
              planSelYear={planSelYear}
              planSelTerm={planSelTerm}
              runPlanEdit={runPlanEdit}
              persist={persist}
            />
          )}
          {(slowCollect || pollDelayed) && (
            <div className="card pad" aria-live="polite">
              <p>{pollDelayed ? '학교 정보 수집 결과를 아직 확인하지 못했어요. 서버에서 처리가 계속되고 있을 수 있습니다.' : '학교 정보 수집이 평소보다 오래 걸리고 있어요. 기존 자료가 있다면 계속 볼 수 있습니다.'}</p>
              {pollDelayed && <button className="secondary" onClick={retryPoll}>수집 상태 다시 확인</button>}
            </div>
          )}
          <SectionBoundary resetKey={route} onHome={() => navigate('home')}>
          {section === 'home' ? (
            <Home
              data={data}
              account={account}
              go={navigate}
              planned={planned}
              catalog={catalog}
              planSemester={selectedSemester}
              planSourceMismatch={sourceMismatch}
              planSourceSemester={storedPlan?.sourceSemester}
              onPainSurvey={openPainSurvey}
            />
          ) : section === 'activities' ? (
            detail === 'recommend' ? <Advisor
              key={`${renderedGeneration}:activity:${route.split('/')[2] ?? ''}`}
              purpose="activity"
              activityId={route.split('/')[2]}
              signedIn={!!account}
              onSaveGoals={setActGoals}
              onSchoolAccount={absorbSchoolAccount}
              onSignIn={requestSignIn}
              data={data}
              catalog={catalog}
              go={navigate}
            /> : <Activities
              detail={detail}
              filter={filter}
              setFilter={setFilter}
              query={query}
              setQuery={setQuery}
              data={data}
              go={navigate}
              save={save}
              setActStage={setActStage}
              addExtActivity={addExtActivity}
              removeExtActivity={removeExtActivity}
            />
          ) : section === 'community' ? (
            <CommunitySection
              signedIn={!!account}
              detail={detail}
              go={navigate}
              onConnect={exitDemo}
              notify={setToast}
            />
          ) : section === 'profile' ? (
            <ProfileSection
              data={data}
              account={account}
              persist={persist}
              focus={detail}
              go={navigate}
            />
          ) : section === 'graduation' ? (
            <GraduationWorkspace
              data={data}
              go={navigate}
              catalog={catalog}
              planned={planned}
              persist={persist}
              detail={detail}
              onPlan={plan}
              notify={setToast}
              infoPending={
                infoPending && !collectStale(infoPending) && !pollDelayed
              }
              infoFailed={infoFailed}
            />
          ) : section === 'courses' ? (
            <Courses
              data={planData}
              plan={plan}
              swap={swapPlan}
              detail={detail}
              go={navigate}
              catalog={catalog}
              failed={catalogFailed}
              retry={retryCatalog}
              notify={setToast}
            />
          ) : section === 'semester-plan' ? (
            <SemesterPlan
              data={data}
              planned={planned}
              plan={plan}
              go={navigate}
              semester={selectedSemester === 'legacy' ? undefined : selectedSemester}
              catalog={catalog}
              persist={persist}
              notify={setToast}
            />
          ) : section === 'timetable' ? (
            <Timetable
              key={`${selectedSemester}:${catalog?.semester ?? 'loading'}`}
              catalog={catalog}
              failed={catalogFailed}
              retry={retryCatalog}
              planned={planned}
              data={planData}
              plan={plan}
              swap={swapPlan}
              notify={setToast}
              onSaveScenario={saveScenario}
              onLoadScenario={loadScenario}
              onDeleteScenario={deleteScenario}
            />
          ) : section === 'calendar' ? (
            <CalendarSection
              data={data}
              persist={persist}
              detail={detail}
              go={navigate}
            />
          ) : section === 'lms' ? (
            <LmsSection
              data={data}
              persist={persist}
              notify={setToast}
              detail={detail}
              serverCollecting={lmsPending && !collectStale(lmsPending) && !pollDelayed}
              collectFailed={lmsFailed}
              collectDelayed={collectStale(lmsPending) || (lmsPending && pollDelayed)}
              lmsUnavailable={account?.snapshot.lms === 'unavailable'}
              lmsError={account?.snapshot.lmsError}
              studentMask={account?.studentMask}
              onAccount={(result) => {
                if (renderedGeneration === accountGeneration.current && accountRef.current)
                  setAccount(result);
              }}
              ext={ext}
              onExtRefresh={() => requestLmsRefresh(true)}
              catalog={catalog}
            />
          ) : section === 'advisor' ? (
            <Advisor
              key={`${renderedGeneration}:service`}
              purpose="service"
              signedIn={!!account}
              onSchoolAccount={absorbSchoolAccount}
              onSignIn={requestSignIn}
              data={data}
              catalog={catalog}
              go={navigate}
            />
          ) : section === 'search' ? (
            <SearchResults
              query={query}
              data={data}
              catalog={catalog}
              plan={plan}
              notify={setToast}
              go={navigate}
            />
          ) : section === 'notifications' ? (
            <Notifications
              account={account}
              data={data}
              planned={planned}
              persist={persist}
              go={navigate}
            />
          ) : section === 'settings' ? (
            <SettingsSection
              account={account}
              data={data}
              persist={persist}
              go={navigate}
              onDeleteAccount={deleteAccount}
              onLogout={logout}
              onResetDemo={resetDemoData}
              catalog={catalog}
              activities={actsSnap}
              notify={setToast}
              ext={ext}
              serverCollecting={lmsPending && !collectStale(lmsPending) && !pollDelayed}
              collectFailed={lmsFailed}
              lmsUnavailable={account?.snapshot.lms === 'unavailable'}
              lmsError={account?.snapshot.lmsError}
              studentMask={account?.studentMask}
              onAccount={(result) => {
                if (renderedGeneration === accountGeneration.current && accountRef.current)
                  setAccount(result);
              }}
              onExtRefresh={() => requestLmsRefresh(true)}
            />
          ) : (
            <section className="card pad">
              <h2>페이지를 찾을 수 없어요.</h2>
              <button className="primary" onClick={() => navigate('home')}>
                홈으로 이동
              </button>
            </section>
          )}
          </SectionBoundary>
          <footer>
            <span>졸업부기</span>
            <span>졸업 요건, 모아서 분석해드려요</span>
            <span>한성대학교 비공식 서비스</span>
          </footer>
        </main>
      </div>
      <NotifPanel
        items={notifItems}
        readIds={data.readIds ?? []}
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        onMarkAll={() =>
          void persist(
            { ...data, readIds: notifItems.map((i) => i.id) },
            '알림을 읽음으로 표시했습니다.',
          )
        }
        go={navigate}
      />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        query={query}
        setQuery={setQuery}
        data={data}
        catalog={catalog}
        go={navigate}
      />
      <ToastStack toasts={toasts} onClose={dismissToast} />
      <InstallHint />
      {ready && !account && !data.consent && (
        <CookieBanner
          onConfirm={() => persist({ ...data, consent: true }, '')}
        />
      )}
      {surveyOpen && (
        <SurveyPage
          key={renderedGeneration}
          data={data}
          onSave={(answers) => persist(
            { ...dataRef.current, ...answers },
            answers.surveyStatus === 'completed' ? '설문 답변을 저장했습니다.' : '',
          )}
          onExit={() => navigate('home')}
        />
      )}
      <SurveyDialog
        dialogRef={painDialog}
        label="학습 고민"
        questions={PAIN_QUESTIONS}
        step={painStep}
        draft={painDraft}
        setDraft={setPainDraft}
        setStep={setPainStep}
        onClose={() => setPainSurvey(false)}
        onSubmit={(prefs) => {
          void persist(
            { ...dataRef.current, painPrefs: prefs },
            '학습 고민을 저장했어요. 맞춤 안내에 반영할게요.',
          ).then((ok) => {
            if (ok) setPainSurvey(false);
          });
        }}
      />
    </div>
  );
}
