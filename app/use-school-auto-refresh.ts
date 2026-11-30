import { useEffect, type RefObject } from 'react';
import type { Account } from './account-flow';
import { apiData, apiFetch } from '@/lib/data/api';
import { isQueuedResponse, waitForCollectTurn } from '@/lib/data/collect-queue';
import { shouldAutoRefreshSchool } from '@/lib/data/freshness';

/** 학교 세션이 볼트에 남아 있으면 앱을 열거나 탭으로 돌아올 때 오래된 학사·수업 정보를
 *  비밀번호 없이 조용히 다시 수집한다. 실패·만료는 화면 흐름을 막지 않고 수동 재연결로 남긴다. */
export function useSchoolAutoRefresh({
  ready,
  demo,
  account,
  accountRef,
  accountGeneration,
  setAccount,
  setToast,
}: {
  ready: boolean;
  demo: boolean;
  account: Account | null;
  accountRef: RefObject<Account | null>;
  accountGeneration: RefObject<number>;
  setAccount: (account: Account) => void;
  setToast: (message: string) => void;
}) {
  const sessionContext = account?.sessionContext;
  useEffect(() => {
    if (!ready || demo || !sessionContext) return;
    const generation = accountGeneration.current;
    const key = `hsu-school-auto-refresh:${sessionContext}`;
    let running = false;
    const run = async () => {
      const current = accountRef.current;
      if (running || document.visibilityState !== 'visible' || !current || generation !== accountGeneration.current) return;
      let lastAttempt: number | null = null;
      try { lastAttempt = Number(sessionStorage.getItem(key)) || null; } catch { return; }
      if (!shouldAutoRefreshSchool({ checkedAt: current.snapshot.checkedAt, now: Date.now(), lastAttempt,
        pending: current.snapshot.lmsPending === true || current.snapshot.infoPending === true })) return;
      running = true;
      try {
        sessionStorage.setItem(key, String(Date.now()));
        const status = await apiData<{ available: boolean; expiresAt: number | null }>(
          await apiFetch('/api/account/lms-refresh-session', { cache: 'no-store' }));
        if (!status.available || !status.expiresAt || status.expiresAt <= Date.now()) return;
        const post = () => apiFetch('/api/account/lms-refresh-session', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
        }, 75000);
        const response = await post();
        if (!response.ok) return;
        let result: Account | { queued: true; running: boolean; position: number } = await apiData(response);
        // 수집 대기열에 들어가면(queued/running) 순번·진행 중 수집이 끝날 때까지
        // 조용히 기다렸다가 한 번 더 요청한다. running은 다른 요청의 같은 계정
        // 수집이므로 끝나면 cooldown 응답으로 결과를 받는다.
        if (isQueuedResponse(result)) {
          const turn = await waitForCollectTurn({ timeoutMs: 300_000 }).catch(() => null);
          if (generation !== accountGeneration.current) return;
          if (turn === null || turn.status === 'ready') {
            const retry = await post();
            if (retry.ok) result = await apiData(retry);
          }
        }
        if (isQueuedResponse(result)) return;
        if (generation !== accountGeneration.current || !accountRef.current) return;
        setAccount(result);
        setToast('저장된 학교 세션으로 최신 학사·수업 정보를 자동으로 확인하고 있어요.');
      } catch {
        /* 자동 재수집 실패는 조용히 넘긴다 — 수동 새로고침 경로가 남아 있다 */
      } finally {
        running = false;
      }
    };
    void run();
    document.addEventListener('visibilitychange', run);
    return () => document.removeEventListener('visibilitychange', run);
  }, [ready, demo, sessionContext, setToast, accountRef, accountGeneration, setAccount]);
}
