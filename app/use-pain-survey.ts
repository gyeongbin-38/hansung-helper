import { useCallback, useEffect, useRef, useState } from 'react';
import type { Account } from './account-flow';
import type { Data } from './sections/data';

/** 학습 고민 설문 — 온보딩 직후 홈에 처음 도착한 계정에 한 번 제안하고
 *  세션 동안 다시 뜨지 않는다. 수동으로는 언제든 다시 열 수 있다. */
export function usePainSurvey({
  ready,
  account,
  data,
  route,
}: {
  ready: boolean;
  account: Account | null;
  data: Data;
  route: string;
}) {
  const [painSurvey, setPainSurvey] = useState(false);
  const [painStep, setPainStep] = useState(0);
  const [painDraft, setPainDraft] = useState<string[]>([]);
  const painDialog = useRef<HTMLDialogElement>(null);

  const openPainSurvey = useCallback(() => {
    setPainStep(0);
    setPainDraft(data.painPrefs ?? []);
    setPainSurvey(true);
  }, [data.painPrefs]);

  useEffect(() => {
    if (!ready || painSurvey) return;
    if (!account?.onboarded || data.painPrefs !== undefined) return;
    if (route.split('/')[0] !== 'home') return;
    try {
      if (sessionStorage.getItem('hsu-pain-survey-offered')) return;
      sessionStorage.setItem('hsu-pain-survey-offered', '1');
    } catch {
      return;
    }
    // oxlint-disable-next-line react/react-compiler -- sessionStorage 제안 이력과 설문 표시를 맞추는 1회성 동기화
    openPainSurvey();
  }, [ready, painSurvey, account?.onboarded, data.painPrefs, route, openPainSurvey]);

  useEffect(() => {
    if (painSurvey) painDialog.current?.showModal();
    else painDialog.current?.close();
  }, [painSurvey]);

  return {
    painSurvey,
    setPainSurvey,
    painStep,
    setPainStep,
    painDraft,
    setPainDraft,
    painDialog,
    openPainSurvey,
  };
}
