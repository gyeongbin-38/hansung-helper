import { useCallback, useEffect, useState } from 'react';

/** 예전 비교과 추천 경로를 현재 경로로 바꿔준다 — 저장된 링크·북마크 호환. */
export function normalizeAdvisorRoute(route: string) {
  if (route === 'activities/apply' || route.startsWith('activities/apply/')) {
    return `activities/recommend${route.slice('activities/apply'.length)}`;
  }
  if (!route.startsWith('advisor/')) return route;
  const activity = route.slice('advisor/'.length);
  return activity === 'activities' ? 'activities/recommend' : `activities/recommend/${activity}`;
}

/** 해시 기반 라우팅 — location.hash를 유일한 출처로 쓰고 앱 내 이동은
 *  go()로 한다. 뒤로가기·직접 링크·커맨드 팔레트가 모두 같은 경로를 탄다. */
export function useHashRoute() {
  const [route, setRoute] = useState('home');
  /* oxlint-disable react/react-compiler -- 해시는 클라이언트에서만 읽는다. */
  useEffect(() => {
    const sync = () => {
      const requested = location.hash.slice(1) || 'home';
      const next = normalizeAdvisorRoute(requested);
      if (next !== requested) history.replaceState(null, '', `${location.pathname}${location.search}#${next}`);
      setRoute(next);
    };
    sync();
    addEventListener('hashchange', sync);
    return () => removeEventListener('hashchange', sync);
  }, []);
  /* oxlint-enable react/react-compiler */
  const go = useCallback((r: string) => {
    const next = normalizeAdvisorRoute(r);
    location.hash = next;
    setRoute(next);
    scrollTo(0, 0);
  }, []);
  /** 스크롤 없이 경로만 바꾼다 — 세션 만료·로그인 직후 리다이렉트처럼
   *  사용자 제스처가 없는 전환에 쓴다. */
  const navigateSilent = useCallback((r: string) => {
    location.hash = r;
    setRoute(r);
  }, []);
  return { route, go, navigateSilent };
}
