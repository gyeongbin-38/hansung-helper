import { useCallback, useEffect, useRef, useState } from 'react';
import { empty, mergeProfile, type Data } from './sections/data';
import type { Account } from './account-flow';
import { accountData, parseDemoData } from './account-data';
import { validateLms, mergeLmsSnapshot } from '@/lib/data/lms';
import {
  apiData,
  apiFetch,
  ApiRequestError,
  getAccountContext,
  setAccountContext,
  shouldResetSession,
} from '@/lib/data/api';
import { DEMO_STORAGE_KEY } from '@/lib/data/demo-storage';
import { surveyEntryRoute } from '@/lib/data/survey';

/** 세션+프로필 데이터의 단일 소유자. 계정 로그인·체험 모드·프로필 저장·
 *  탭 간 세션 동기화·서버 수집 스냅샷 병합을 한 곳에서 다룬다.
 *  화면 조합(page.tsx)은 이 훅이 돌려주는 상태와 동작만 사용한다. */
export function useSessionData({
  go,
  navigateSilent,
  setToast,
  onDemoCleared,
}: {
  go: (route: string) => void;
  navigateSilent: (route: string) => void;
  setToast: (message: string) => void;
  /** 체험 데이터가 초기화될 때 화면 측 검색어·필터도 비울 수 있게 한다. */
  onDemoCleared?: () => void;
}) {
  const [data, setData] = useState<Data>(empty);
  const [ready, setReady] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [demo, setDemo] = useState(false);
  const [accountError, setAccountError] = useState('');
  // 비동기 요청이 로그아웃·계정 전환 뒤 새 세션에 반영되지 않도록 한다.
  const accountGeneration = useRef(0);
  const signInReturnRoute = useRef('home');
  // latest-value ref — 비동기 콜백(타이머·메시지·fetch 응답)이 구독 갱신 없이
  // 항상 최신 상태를 읽게 한다. 이벤트가 커밋과 ref 갱신 사이에 끼어들 수 있는
  // effect-write 방식보다 렌더 시점 동기화가 이 상호작용에는 정확하다.
  /* oxlint-disable react/react-compiler -- deliberate latest-value refs: async callbacks must read post-commit state */
  const accountRef = useRef(account);
  accountRef.current = account;
  const demoRef = useRef(demo);
  demoRef.current = demo;
  const readyRef = useRef(ready);
  readyRef.current = ready;
  const dataRef = useRef(data);
  dataRef.current = data;
  const onDemoClearedRef = useRef(onDemoCleared);
  onDemoClearedRef.current = onDemoCleared;
  /* oxlint-enable react/react-compiler */
  const allowExtensionImport = useRef(false);
  const sessionChannel = useRef<BroadcastChannel | null>(null);
  // 계정 프로필 쓰기를 직렬화 — 같은 탭의 연속 저장이 rev 충돌을
  // 일으키지 않게 순서대로 보낸다.
  const persistSeq = useRef(Promise.resolve());
  const enqueue = <T,>(job: () => Promise<T>): Promise<T> => {
    const run = persistSeq.current.then(job);
    persistSeq.current = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  // 다른 탭의 세션 변경·서버의 세션 무효화 신호를 받아 로그인 상태를 정리한다.
  useEffect(() => {
    const resetSession = () => {
      if (demoRef.current) return;
      accountGeneration.current += 1;
      setAccountContext(null);
      allowExtensionImport.current = false;
      setAccount(null);
      setData(empty);
      navigateSilent('home');
      setAccountError('계정이 변경되었거나 로그인이 만료되었습니다. 새로고침해 현재 계정을 확인해 주세요.');
    };
    window.addEventListener('hansung-session-invalid', resetSession);
    let channel: BroadcastChannel | undefined;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel('hansung-session-v1');
        sessionChannel.current = channel;
        channel.onmessage = (event) => {
          const { type, context } = event.data ?? {};
          if (shouldResetSession(type, context, getAccountContext())) resetSession();
        };
      }
    } catch { /* 서버의 세션 검사가 탭 간 알림 실패를 보완한다 */ }
    return () => {
      window.removeEventListener('hansung-session-invalid', resetSession);
      sessionChannel.current = null;
      channel?.close();
    };
  }, [navigateSilent]);

  // Browser storage is read after hydration to keep the initial server render stable.
  /* oxlint-disable react/react-compiler -- Hydrate device-local browser state after server render. */
  useEffect(() => {
    let active = true;
    const generation = accountGeneration.current;
    apiFetch('/api/account', { cache: 'no-store' })
      .then(async (response) => {
        if (response.ok) {
          const result = await apiData<Account>(response);
          if (active && generation === accountGeneration.current) {
            setAccountContext(result.sessionContext);
            allowExtensionImport.current = true;
            setAccount(result);
            const next = accountData(result);
            setData(next);
            if ((!location.hash || location.hash === '#home') && surveyEntryRoute(next) === 'survey') {
              navigateSilent('survey');
            }
          }
        } else if (response.status !== 401 && active)
          setAccountError(
            '계정 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.',
          );
      })
      .catch(() => {
        if (active) setAccountError('계정 서버에 연결하지 못했습니다.');
      })
      .finally(() => {
        if (active) setReady(true);
      });
    return () => {
      active = false;
    };
  }, [navigateSilent]);
  /* oxlint-enable react/react-compiler */

  // 서버 스냅샷의 lmsData가 로컬보다 새로우면 흡수한다 — 로그인 응답에
  // 실린 데이터, 지연 수집 완료, 재수집 결과 모두 이 경로로 반영된다.
  useEffect(() => {
    const serverLms = validateLms(account?.snapshot.lmsData);
    if (!serverLms) return;
    // oxlint-disable-next-line react/react-compiler -- 서버 스냅샷을 상태로 동기화하는 외부 시스템 반영
    setData((prev) =>
      !prev.lms?.fetchedAt || serverLms.fetchedAt > prev.lms.fetchedAt
        ? { ...prev, lms: mergeLmsSnapshot(prev.lms, serverLms) }
        : prev,
    );
  }, [account?.snapshot.lmsData]);

  // 다른 탭에서 체험 데이터를 초기화하면 이 탭의 화면도 비운다.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== DEMO_STORAGE_KEY || event.newValue !== null || !demoRef.current || accountRef.current) return;
      dataRef.current = empty;
      setData(empty);
      onDemoClearedRef.current?.();
      setToast('다른 탭에서 체험 데이터를 초기화했습니다.');
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [setToast]);

  async function persist(
    next: Data,
    msg = '저장했습니다.',
    complete?: boolean,
  ) {
    const generation = accountGeneration.current;
    try {
      if (account) {
        // 호출 시점의 화면 상태를 base로 둔다 — 큐에서 기다리는 동안 앞선
        // 저장이 반영될 수 있으므로 전송 직전에 3-way 병합으로 내 변경분만
        // 얹는다(같은 탭 연속 쓰기가 서로를 덮어쓰지 않게).
        const baseAtCall = dataRef.current;
        return await enqueue(async () => {
          if (generation !== accountGeneration.current) throw new Error('session-changed');
          const send = mergeProfile(baseAtCall, next, dataRef.current);
          const response = await apiFetch('/api/account/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...send,
              // 전송 시점의 최신 rev — 큐에서 기다리는 동안 이전 저장이
              // rev를 올렸을 수 있으므로 next가 아닌 dataRef를 본다.
              rev: dataRef.current.rev ?? send.rev ?? 0,
              onboarded: complete ?? account.onboarded,
            }),
          });
          if (generation !== accountGeneration.current) return false;
          if (!response.ok) {
            let errorMessage = '저장하지 못했습니다.';
            try {
              await apiData(response);
            } catch (error) {
              if (error instanceof ApiRequestError) errorMessage = error.message;
            }
            if (generation !== accountGeneration.current) return false;
            // 충돌 시 자동 재시도는 같은 필드의 상대방 변경을 덮을 수 있다.
            // 서버 저장값은 그대로 두고 현재 입력을 화면에 남긴다.
            if (response.status === 409) {
              setData(send);
              setToast('다른 기기에서 먼저 저장했습니다. 입력 내용을 확인한 뒤 새로고침해 주세요.');
              return false;
            }
            setToast(errorMessage);
            return false;
          }
          const result = await apiData<{ saved: true; rev?: number }>(response);
          if (generation !== accountGeneration.current) return false;
          const stored = { ...send, rev: result.rev ?? send.rev };
          dataRef.current = stored;
          setAccount((current) => current ? {
            ...current,
            profile: stored,
            onboarded: complete ?? account.onboarded,
          } : current);
          setData(stored);
          if (msg) setToast(msg);
          return true;
        });
      }
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
      setData(next);
      if (msg) setToast(msg);
      return true;
    } catch {
      if (generation !== accountGeneration.current) return false;
      setToast('저장하지 못했습니다. 입력 내용은 유지됩니다.');
      return false;
    }
  }
  /* oxlint-disable react/react-compiler -- deliberate latest-function ref: 확장 브리지가 구독 갱신 없이 최신 persist를 호출한다 */
  const persistRef = useRef<typeof persist | null>(null);
  persistRef.current = persist;
  /* oxlint-enable react/react-compiler */

  const clearExtensionCache = useCallback(
    () =>
      window.postMessage(
        { type: 'hsu-lms-clear-cache-request' },
        location.origin,
      ),
    [],
  );

  async function logout() {
    if (!window.confirm('정말 로그아웃하시겠습니까?')) return;
    accountGeneration.current += 1;
    const generation = accountGeneration.current;
    const context = getAccountContext();
    allowExtensionImport.current = false;
    try {
      const response = await apiFetch('/api/account/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (generation !== accountGeneration.current) return;
      if (!response.ok) throw new Error();
      try { sessionChannel.current?.postMessage({ type: 'session-ended', context }); } catch { /* 알림 실패는 로그아웃을 방해하지 않는다 */ }
      clearExtensionCache();
      setAccountContext(null);
      setAccount(null);
      setDemo(false);
      setData(empty);
      go('home');
    } catch {
      if (generation !== accountGeneration.current) return;
      allowExtensionImport.current = true;
      setToast('로그아웃 결과를 확인하지 못했습니다. 다시 확인해 주세요.');
    }
  }

  async function deleteAccount() {
    if (
      !window.confirm(
        '학사 도우미 계정의 프로필·계획·학교 수집 정보와 모든 로그인 세션을 삭제할까요? 복구할 수 없습니다. 학교 원본과 이 브라우저의 별도 체험 데이터는 유지됩니다.',
      )
    )
      return;
    accountGeneration.current += 1;
    const generation = accountGeneration.current;
    const context = getAccountContext();
    allowExtensionImport.current = false;
    try {
      const response = await apiFetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (generation !== accountGeneration.current) return;
      if (!response.ok) throw new Error();
      try { sessionChannel.current?.postMessage({ type: 'session-ended', context }); } catch { /* 알림 실패는 탈퇴를 방해하지 않는다 */ }
      clearExtensionCache();
      setAccountContext(null);
      setAccount(null);
      setData(empty);
      go('home');
    } catch {
      if (generation !== accountGeneration.current) return;
      allowExtensionImport.current = true;
      setToast('계정 삭제 결과를 확인하지 못했습니다. 로그인 상태를 확인해 주세요.');
    }
  }

  const onAuthenticated = useCallback(
    (result: Account) => {
      accountGeneration.current += 1;
      setAccountContext(result.sessionContext);
      try { sessionChannel.current?.postMessage({ type: 'session-changed', context: result.sessionContext }); } catch { /* ignore */ }
      clearExtensionCache();
      allowExtensionImport.current = true;
      setAccount(result);
      const next = accountData(result);
      setData(next);
      const returnRoute = signInReturnRoute.current;
      signInReturnRoute.current = 'home';
      go(returnRoute === 'home' ? surveyEntryRoute(next) : returnRoute);
    },
    [go, clearExtensionCache],
  );

  const onDemo = useCallback(() => {
    accountGeneration.current += 1;
    clearExtensionCache();
    allowExtensionImport.current = false;
    setDemo(true);
    let demoData = empty;
    try {
      demoData = parseDemoData(localStorage.getItem(DEMO_STORAGE_KEY)) ?? empty;
    } catch {
      demoData = empty;
    }
    setData(demoData);
    go(surveyEntryRoute(demoData));
  }, [go, clearExtensionCache]);

  function exitDemo() {
    setDemo(false);
    setData(empty);
  }

  /** 로그인 화면으로 돌아간다 — 현재 경로를 기억해 로그인 후 복귀한다. */
  function beginSignInReturn(returnRoute: string) {
    signInReturnRoute.current = returnRoute;
    accountGeneration.current += 1;
    setDemo(false);
    setData(empty);
  }

  function resetDemoData(): boolean {
    try {
      localStorage.removeItem(DEMO_STORAGE_KEY);
      if (!accountRef.current && demoRef.current) {
        dataRef.current = empty;
        setData(empty);
        onDemoClearedRef.current?.();
      }
      setToast('이 브라우저의 체험 데이터를 초기화했습니다.');
      return true;
    } catch {
      setToast('체험 데이터를 초기화하지 못했습니다. 브라우저 저장 설정을 확인해 주세요.');
      return false;
    }
  }

  return {
    data,
    setData,
    ready,
    account,
    setAccount,
    demo,
    setDemo,
    accountError,
    accountGeneration,
    signInReturnRoute,
    accountRef,
    demoRef,
    readyRef,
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
    clearExtensionCache,
  };
}
