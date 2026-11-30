const ENTITIES: Record<string, string> = {
  '&nbsp;': ' ',
  '&#160;': ' ',
  '&amp;': '&',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&lt;': '<',
  '&gt;': '>',
};

/** 스크립트·스타일 블록 제거. 중첩·분할된 태그는 한 번의 치환으로
 *  새로운 스크립트 조각이 다시 조립될 수 있어 더 이상 바뀌지 않을
 *  때까지 반복한다. 닫는 태그는 `</script >`처럼 공백이 섞인 형태도 허용. */
export function stripScriptBlocks(s: string): string {
  let out = s;
  for (let i = 0; i < 20; i += 1) {
    const next = out.replace(
      /<(?:script|style)\b[^>]*>[\s\S]*?<\/(?:script|style)[^>]*>/gi,
      '',
    );
    if (next === out) break;
    out = next;
  }
  return out;
}

/** HTML 주석 제거 — 스크립트 블록과 같은 이유로 fixpoint까지 반복한다. */
export function stripHtmlComments(s: string): string {
  let out = s;
  for (let i = 0; i < 20; i += 1) {
    const next = out.replace(/<!--[\s\S]*?-->/g, '');
    if (next === out) break;
    out = next;
  }
  return out;
}

/** 엔티티 디코딩 — 반드시 한 번의 패스로만 푼다. 여러 단계로 나눠 풀면
 *  '&amp;lt;'가 '&lt;'를 거쳐 '<'까지 내려가는 이중 디코딩이 생긴다.
 *  올바른 결과는 '&lt;' 문자열이다. */
export function decodeEntitiesOnce(s: string): string {
  return s.replace(
    /&(?:nbsp|amp|quot|#39|#160|apos|lt|gt);/gi,
    (m) => ENTITIES[m.toLowerCase()] ?? m,
  );
}

/** HTML 스크립트·태그를 걷어내고 엔티티를 풀어 평문으로 만든다.
 *  학교 공지·일정 크롤링 결과의 본문 정제에 공용으로 사용한다.
 *  출력은 텍스트 전용 — HTML로 재주입하면 안 된다. */
export function stripHtmlText(s: string): string {
  const out = stripScriptBlocks(s).replace(/<[^>]+>/g, ' ');
  return decodeEntitiesOnce(out).replace(/\s+/g, ' ').trim();
}
