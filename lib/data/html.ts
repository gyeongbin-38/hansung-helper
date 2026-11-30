/** HTML 스크립트·태그를 걷어내고 엔티티를 풀어 평문으로 만든다.
 *  학교 공지·일정 크롤링 결과의 본문 정제에 공용으로 사용한다. */
export function stripHtmlText(s: string): string {
  return s
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}
