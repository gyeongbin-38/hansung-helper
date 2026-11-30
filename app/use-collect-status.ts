import { useEffect, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import type { Account } from './account-flow';
import type { Data } from './sections/data';
import { applyInfo } from './account-data';
import { validateLms, mergeLmsSnapshot } from '@/lib/data/lms';
import { validateInfo } from '@/lib/data/info';
import { apiData, apiFetch } from '@/lib/data/api';
import { useSlowLoading } from './use-slow-loading';

/** 서버 지연 수집(waitUntil) 진행 중이면 완료/실패까지 짧게 폴링해
 *  결과를 즉시 반영한다. LMS·종합정보 수집 모두 이 루프가 받는다.
 *  수집 예산(60s)+여유를 넘긴 pending은 워커 중도 종료로 간주해
 *  무한 "수집 중" 대신 지연 안내로 전환한다. */
export function useCollectStatus({
  account,
  setAccount,
  setData,
  accountGeneration,
}: {
  account: Account | null;
  setAccount: (account: Account) => void;
  setData: Dispatch<SetStateAction<Data>>;
  accountGeneration: RefObject<number>;
}) {
  const lmsPending = account?.snapshot.lmsPending === true;
  const infoPending = account?.snapshot.infoPending === true;
  const [pollRetry, setPollRetry] = useState(0);
  const [pollDelayed, setPollDelayed] = useState(false);
  const slowCollect = useSlowLoading(lmsPending || infoPending, 20000);
  useEffect(() => {
    // oxlint-disable-next-line react/react-compiler -- 새 수집 주기 시작 시 지연 표시를 초기화하는 상태 동기화
    setPollDelayed(false);
    if (!lmsPending && !infoPending) return;
    const generation = accountGeneration.current;
    let cancelled = false,
      tries = 0,
      timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      tries += 1;
      try {
        const res = await apiFetch('/api/account', { cache: 'no-store' });
        if (res.ok) {
          const result = await apiData<Account>(res);
          if (cancelled || generation !== accountGeneration.current) return;
          setAccount(result);
          const serverLms = validateLms(result.snapshot?.lmsData);
          if (serverLms)
            setData((prev) =>
              !prev.lms?.fetchedAt || serverLms.fetchedAt > prev.lms.fetchedAt
                ? { ...prev, lms: mergeLmsSnapshot(prev.lms, serverLms) }
                : prev,
            );
          const info = validateInfo(result.snapshot?.infoData);
          if (info) setData((prev) => applyInfo(prev, info));
          // 수집이 끝났으면(성공·실패 무관) 폴링 중단
          const snap = result.snapshot;
          const doneLms =
            !snap?.lmsPending || !!snap?.lmsFailedAt;
          const doneInfo =
            !snap?.infoPending || !!snap?.infoFailedAt;
          if (doneLms && doneInfo) return;
        }
      } catch {
        /* 다음 주기에 재시도 */
      }
      if (!cancelled && generation === accountGeneration.current) {
        if (tries < 8) timer = setTimeout(poll, 8000);
        else setPollDelayed(true);
      }
    };
    timer = setTimeout(poll, 6000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [lmsPending, infoPending, pollRetry, accountGeneration, setAccount, setData]);

  // 마커 도입 전의 스냅샷은 connected인데 lmsData·pending이 없는 상태로
  // 남을 수 있어 그것도 실패로 분류한다.
  const [nowTick, setNowTick] = useState(() => Date.now());
  useEffect(() => {
    const checkedAt = account?.snapshot.checkedAt;
    if ((!lmsPending && !infoPending) || !checkedAt) return;
    const remaining = Date.parse(checkedAt) + 5 * 60e3 - Date.now();
    if (remaining <= 0) {
      // oxlint-disable-next-line react/react-compiler -- 만료 시각 도달을 상태로 옮기는 시계 동기화
      setNowTick(Date.now());
      return;
    }
    const timer = setTimeout(() => setNowTick(Date.now()), remaining);
    return () => clearTimeout(timer);
  }, [lmsPending, infoPending, account?.snapshot.checkedAt]);
  const collectStale = (pending: boolean) =>
    pending &&
    !!account?.snapshot.checkedAt &&
    Date.parse(account.snapshot.checkedAt) + 5 * 60e3 <= nowTick;
  const lmsFailed =
    !!account?.snapshot.lmsFailedAt ||
    (account?.snapshot.lms === 'connected' &&
      !account.snapshot.lmsData &&
      !account.snapshot.lmsPending);
  // 종합정보 수집 실패 — 포털은 연결됐는데 infoData가 없는 상태 포함
  const infoFailed =
    !!account?.snapshot.infoFailedAt ||
    (account?.snapshot.portal === 'connected' &&
      !account.snapshot.infoData &&
      !account.snapshot.infoPending);

  return {
    lmsPending,
    infoPending,
    pollDelayed,
    retryPoll: () => setPollRetry((n) => n + 1),
    slowCollect,
    collectStale,
    lmsFailed,
    infoFailed,
  };
}
