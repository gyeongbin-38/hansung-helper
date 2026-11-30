import { useEffect, useState, type RefObject } from 'react';
import type { Account } from './account-flow';
import type { Data } from './sections/data';
import type { Catalog } from '@/lib/data/catalog';
import { semesterStartTs } from '@/lib/data/catalog';
import type { ActivitySnapshot } from '@/lib/data/activities';
import {
  reminderTargets,
  stageReminderTargets,
  activityReminderTargets,
} from '@/lib/data/notifs';
import { currentSemesterStart } from '@/lib/data/lms';
import {
  currentPushEndpoint,
  ensurePushSubscription,
  pushSupported,
} from '@/lib/push-client';

type PersistFn = (next: Data, msg?: string, complete?: boolean) => Promise<boolean>;

/** 마감 푸시 구독 + 브라우저 로컬 알림 예약.
 *  푸시가 연결된 기기에서는 LMS 마감 로컬 예약을 끈다 — 서버가 같은 id로 보낸다.
 *  브라우저 알림은 opt-in + 권한 부여된 경우에만 앱이 열려 있는 동안 예약된다(푸시 아님).
 *  발송분은 notifiedIds에 기록해 중복 발송을 막는다. */
export function usePushNotifications({
  account,
  data,
  catalog,
  actsSnap,
  persist,
  dataRef,
}: {
  account: Account | null;
  data: Data;
  catalog: Catalog | null;
  actsSnap: ActivitySnapshot | null;
  persist: PersistFn;
  dataRef: RefObject<Data>;
}) {
  const [pushOn, setPushOn] = useState(false);
  const notifWanted = !!data.notifEnabled;
  useEffect(() => {
    if (!account || !notifWanted || !pushSupported()) {
      // oxlint-disable-next-line react/react-compiler -- 구독 조건이 해제될 때 로컬 예약을 끄는 상태 동기화
      setPushOn(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const ep =
        (await currentPushEndpoint()) ?? (await ensurePushSubscription());
      if (!cancelled) setPushOn(!!ep);
    })();
    return () => {
      cancelled = true;
    };
  }, [account, notifWanted]);

  useEffect(() => {
    const d = data;
    if (
      !d.notifEnabled ||
      typeof Notification === 'undefined' ||
      Notification.permission !== 'granted'
    )
      return;
    const fired = new Set(d.notifiedIds ?? []);
    const before =
      (catalog?.semester ? semesterStartTs(catalog.semester) : null) ??
      currentSemesterStart(Date.now());
    const targets = [
      ...activityReminderTargets(actsSnap, d.saved, Date.now(), d.actStatus),
      // 활동 라이프사이클(수료·포인트 확인) + LMS 마감 — 같은 예약 큐
      ...stageReminderTargets({
        actStatus: d.actStatus,
        acts: actsSnap,
        extActivities: d.extActivities,
        now: Date.now(),
      }),
      // 푸시가 연결된 기기에서는 LMS 마감을 서버가 보낸다 — 로컬 예약은
      // 비활동(활동·단계) 알림만 남긴다.
      ...(d.lms && !pushOn
        ? reminderTargets(d.lms, Date.now(), undefined, undefined, before)
        : []),
    ].sort((a, b) => a.fireAt - b.fireAt);
    const timers = targets
      .filter((r) => !fired.has(r.id))
      .map((r) =>
        setTimeout(() => {
          new Notification(r.title, { body: r.body });
          const cur = dataRef.current;
          void persist(
            {
              ...cur,
              notifiedIds: [...(cur.notifiedIds ?? []), r.id].slice(-200),
            },
            '',
          );
        }, Math.max(0, r.fireAt - Date.now())),
      );
    return () => timers.forEach(clearTimeout);
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- 알림 발송 기록(notifiedIds)·persist는 재예약 트리거가 아니다: 마감 재료만 deps에 둔다
  }, [data.notifEnabled, data.lms, data.actStatus, data.extActivities, data.saved, catalog, actsSnap, pushOn]);
}
