import { empty, type Data } from './sections/data';
import { validateLms, mergeLmsSnapshot } from '@/lib/data/lms';
import { validateInfo, type InfoSnapshot } from '@/lib/data/info';
import type { Account } from './account-flow';

/** 종합정보 수집 스냅샷을 Data에 반영 — 빈칸 프로필 필드만 채우고
 *  사용자 입력값은 절대 덮어쓰지 않는다. */
export function applyInfo(prev: Data, info: InfoSnapshot): Data {
  const next = { ...prev, info };
  if (!next.year && info.admitYear) next.year = String(info.admitYear);
  if ((!next.dept || next.dept === '소속 미입력') && info.dept)
    next.dept = info.dept;
  if ((!next.name || next.name === '김부기' || next.name === '한성인') && info.name)
    next.name = info.name;
  return next;
}

/** 계정 프로필 + 로그인 시 서버 수집 LMS·종합정보 스냅샷을 Data로 병합.
 *  LMS는 더 최신 fetchedAt 쪽이 이김 (수동 가져오기 파일이 최신이면 유지).
 *  info는 서버 작성 전용이라 snapshot 값이 유일한 출처다. */
export function accountData(result: Account): Data {
  const merged = { ...empty, ...result.profile };
  merged.lms = validateLms(merged.lms) ?? undefined;
  const serverLms = validateLms(result.snapshot?.lmsData);
  if (
    serverLms &&
    (!merged.lms?.fetchedAt || serverLms.fetchedAt > merged.lms.fetchedAt)
  )
    merged.lms = mergeLmsSnapshot(merged.lms, serverLms);
  const info = validateInfo(result.snapshot?.infoData);
  return info ? applyInfo(merged, info) : merged;
}

/** localStorage에 저장된 체험 데이터를 검증해 Data로 복원한다.
 *  필수 배열 필드가 없거나 선택 필드의 형태가 어긋나면 null — 깨진
 *  저장값으로 앱이 열리지 않게 한다. */
export function parseDemoData(raw: string | null): Data | null {
  if (raw === null) return null;
  try {
    const d = JSON.parse(raw);
    if (
      Array.isArray(d.saved) &&
      Array.isArray(d.planned) &&
      Array.isArray(d.events) &&
      (d.completed === undefined || Array.isArray(d.completed)) &&
      (d.ruleOverrides === undefined ||
        (d.ruleOverrides && typeof d.ruleOverrides === 'object')) &&
      (d.readIds === undefined || Array.isArray(d.readIds)) &&
      (d.notifiedIds === undefined || Array.isArray(d.notifiedIds)) &&
      (d.actPrefs === undefined || Array.isArray(d.actPrefs)) &&
      (d.actGoals === undefined || Array.isArray(d.actGoals)) &&
      (d.painPrefs === undefined || Array.isArray(d.painPrefs)) &&
      (d.actStatus === undefined ||
        (d.actStatus &&
          typeof d.actStatus === 'object' &&
          !Array.isArray(d.actStatus))) &&
      (d.extActivities === undefined || Array.isArray(d.extActivities)) &&
      (d.lmsMatch === undefined ||
        (d.lmsMatch &&
          typeof d.lmsMatch === 'object' &&
          !Array.isArray(d.lmsMatch))) &&
      (d.plans === undefined ||
        (d.plans && typeof d.plans === 'object' && !Array.isArray(d.plans))) &&
      (d.lms === undefined || typeof d.lms === 'object')
    ) {
      const next = { ...empty, ...d };
      next.lms = validateLms(d.lms) ?? undefined;
      const info = validateInfo(d.info);
      return info ? applyInfo(next, info) : next;
    }
    return null;
  } catch {
    return null;
  }
}
