import { useEffect, useRef, useState, type RefObject } from 'react';
import type { Data } from './sections/data';
import type { Account } from './account-flow';
import { validateLms, mergeLmsSnapshot, canImportExtensionLms } from '@/lib/data/lms';

export type ExtensionState = {
  installed: boolean;
  version?: string;
  status: 'idle' | 'syncing' | 'success' | 'login-required' | 'failed';
  error?: string;
};

type PersistFn = (next: Data, msg?: string, complete?: boolean) => Promise<boolean>;

/** 확장 프로그램(extension/) ↔ 앱 브리지 프로토콜:
 *    수신 hsu-extension-ready / hsu-lms-status / hsu-lms-import
 *    발신 hsu-extension-ping / hsu-lms-refresh-request / hsu-lms-clear-cache-request
 *  상태는 ext 한 곳에 모으고 fetchedAt만 데이터 시각의 근거로 쓴다. */
export function useExtensionBridge({
  readyRef,
  accountRef,
  demoRef,
  dataRef,
  allowExtensionImport,
  persistRef,
}: {
  readyRef: RefObject<boolean>;
  accountRef: RefObject<Account | null>;
  demoRef: RefObject<boolean>;
  dataRef: RefObject<Data>;
  allowExtensionImport: RefObject<boolean>;
  persistRef: RefObject<PersistFn | null>;
}) {
  const [ext, setExt] = useState<ExtensionState>({ installed: false, status: 'idle' });
  /* oxlint-disable react/react-compiler -- deliberate latest-value ref: 주기 타이머가 최신 확장 상태를 읽는다 */
  const extRef = useRef(ext);
  extRef.current = ext;
  /* oxlint-enable react/react-compiler */
  const syncTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const requestLmsRefresh = (force: boolean) => {
    if (!extRef.current.installed) return;
    setExt((p) => ({ ...p, status: 'syncing', error: undefined }));
    if (syncTimeout.current) clearTimeout(syncTimeout.current);
    // 수집은 과목당 최대 수십 초 — 응답 없음 2분이면 실패로 간주
    syncTimeout.current = setTimeout(
      () =>
        setExt((p) =>
          p.status === 'syncing'
            ? { ...p, status: 'failed', error: '수집 시간이 초과됐습니다.' }
            : p,
        ),
      120e3,
    );
    window.postMessage(
      { type: 'hsu-lms-refresh-request', force },
      location.origin,
    );
  };

  useEffect(() => {
    const endSync = (patch: Partial<ExtensionState>) => {
      if (syncTimeout.current) clearTimeout(syncTimeout.current);
      setExt((p) => ({ ...p, ...patch }));
    };
    const onMsg = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== location.origin) return;
      const d = e.data as
        | {
            type?: string;
            payload?: unknown;
            status?: string;
            error?: string;
            version?: string;
          }
        | null
        | undefined;
      if (d?.type === 'hsu-extension-ready') {
        setExt((p) => ({
          ...p,
          installed: true,
          version:
            typeof d.version === 'string' ? d.version : p.version,
        }));
        return;
      }
      if (d?.type === 'hsu-lms-status') {
        if (d.status === 'syncing')
          setExt((p) => ({ ...p, status: 'syncing', error: undefined }));
        else if (d.status === 'success') endSync({ status: 'success' });
        else if (d.error === 'cosmos-login-required')
          endSync({ status: 'login-required' });
        else
          endSync({
            status: 'failed',
            error: typeof d.error === 'string' ? d.error : '알 수 없는 오류',
          });
        return;
      }
      if (d?.type !== 'hsu-lms-import' || !d.payload) return;
      if (
        !readyRef.current ||
        !allowExtensionImport.current ||
        (!accountRef.current && !demoRef.current)
      )
        return;
      // 확장 데이터에는 검증 가능한 LMS 계정 식별자가 없다. 다른 학생의
      // 세션에서 가져온 자료가 로그인 계정에 저장되지 않도록 차단한다.
      if (!canImportExtensionLms(!!accountRef.current)) {
        endSync({ status: 'failed', error: '확장 프로그램의 학교 계정을 확인할 수 없어 가져오기를 중단했습니다. 학교 계정으로 다시 수집해 주세요.' });
        return;
      }
      const valid = validateLms(d.payload);
      if (!valid) {
        endSync({ status: 'failed', error: '수집 데이터 형식이 올바르지 않습니다.' });
        return;
      }
      const cur = dataRef.current;
      if (cur.lms?.fetchedAt && valid.fetchedAt <= cur.lms.fetchedAt) {
        endSync({ status: 'success' });
        return;
      }
      void persistRef.current?.(
        { ...cur, lms: mergeLmsSnapshot(cur.lms, valid) },
        '확장 프로그램이 최신 수업 현황을 가져왔습니다.',
      ).then((saved) => {
        endSync(
          saved
            ? { status: 'success', error: undefined }
            : { status: 'failed', error: '수집 데이터 저장에 실패했습니다.' },
        );
      });
    };
    addEventListener('message', onMsg);
    // content script가 리스너보다 먼저 ready를 보냈을 수 있으므로 능동 확인
    window.postMessage({ type: 'hsu-extension-ping' }, location.origin);
    const reping = setTimeout(
      () =>
        window.postMessage({ type: 'hsu-extension-ping' }, location.origin),
      2500,
    );
    return () => {
      removeEventListener('message', onMsg);
      clearTimeout(reping);
      if (syncTimeout.current) clearTimeout(syncTimeout.current);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- 마운트 1회 구독: ref들은 렌더 시점에 최신값으로 갱신되므로 재구독이 필요 없다
  }, []);

  // 앱이 열려 있고 보이는 동안 15분마다 확장 수집을 요청한다. hidden이면
  // 돌지 않고, 다시 보일 때 fetchedAt 기준으로 오래됐을 때만 즉시 요청 —
  // 백그라운드 5분 캐시·진행 중 공유와 함께 중복 수집을 막는다.
  useEffect(() => {
    const REFRESH_MS = 15 * 60e3;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      const s = extRef.current;
      if (!s.installed || s.status === 'syncing') return;
      const at = dataRef.current.lms?.fetchedAt;
      const t = at ? Date.parse(at) : NaN;
      if (Number.isNaN(t) || Date.now() - t >= REFRESH_MS)
        requestLmsRefresh(false);
    };
    const iv = setInterval(tick, 60e3);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(iv);
      document.removeEventListener('visibilitychange', tick);
    };
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- requestLmsRefresh·refs는 안정 참조: 1분 타이머는 한 번만 만든다
  }, []);

  return { ext, requestLmsRefresh };
}
