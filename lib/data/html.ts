const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&#160;': ' ',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
};

/** HTML 스크립트·태그를 걷어내고 엔티티를 풀어 평문으로 만든다.
 *  학교 공지·일정 크롤링 결과의 본문 정제에 공용으로 사용한다.
 *  출력은 텍스트 전용 — HTML로 재주입하면 안 된다. */
export function stripHtmlText(s: string): string {
  // 스크립트 블록 제거는 중첩·분할된 태그가 새 조합을 만들 수 있어
  // 더 이상 바뀌지 않을 때까지 반복한다.
  let out = s;
  for (let i = 0; i < 20; i += 1) {
    const next = out.replace(/<script\b[^>]*>[\s\S]*?<\/script[^>]*>/gi, '');
    if (next === out) break;
    out = next;
  }
  out = out.replace(/<[^>]+>/g, ' ');
  // 엔티티는 한 번의 패스로만 푼다 — '&amp;nbsp;'는 '&nbsp;' 문자열이
  // 맞고 공백이 아니다(이중 디코딩 방지).
  out = out.replace(/&(?:nbsp|amp|quot|#39|#160);/gi, (m) => ENTITIES[m.toLowerCase()] ?? m);
  return out.replace(/\s+/g, ' ').trim();
}
