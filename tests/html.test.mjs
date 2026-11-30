import assert from 'node:assert/strict';
import { stripScriptBlocks, stripHtmlComments, decodeEntitiesOnce, stripHtmlText } from '../lib/data/html.ts';

// stripScriptBlocks — 기본 제거
assert.equal(stripScriptBlocks('<p>안녕</p><script>alert(1)</script><p>세계</p>'), '<p>안녕</p><p>세계</p>');
assert.equal(stripScriptBlocks('<style>.x{color:red}</style><div>본문</div>'), '<div>본문</div>');
// 대소문자·속성·여러 줄
assert.equal(stripScriptBlocks('<SCRIPT src="x">var a=1;\nvar b=2;</SCRIPT>텍스트'), '텍스트');
assert.equal(stripScriptBlocks('<script type="text/javascript" defer>x</script>남음'), '남음');
// 공백 섞인 닫는 태그
assert.equal(stripScriptBlocks('<script>x</script >후속'), '후속');
// 재조립 공격 — 내부 쌍 제거로 새 쌍이 만들어져도 fixpoint까지 반복해 제거
assert.equal(stripScriptBlocks('<sc<script></script>ript>alert(1)</script>'), '');
// 여러 쌍 한 번에
assert.equal(stripScriptBlocks('<script>a</script>중간<script>b</script>'), '중간');
// 스크립트 없는 입력은 그대로
assert.equal(stripScriptBlocks('<div>평범한 마크업</div>'), '<div>평범한 마크업</div>');

// stripHtmlComments
assert.equal(stripHtmlComments('앞<!-- 주석 -->뒤'), '앞뒤');
assert.equal(stripHtmlComments('<!-- 여러\n줄\n주석 -->본문'), '본문');
// 중첩 — non-greedy라 첫 닫힘까지만 잘려 잔여 '-->'가 남는 현재 동작 문서화
assert.equal(stripHtmlComments('<!--x<!--y-->z-->'), 'z-->');
assert.equal(stripHtmlComments('주석 없음'), '주석 없음');
// 수렴성 — 출력에는 완전한 주석 쌍이 남지 않는다
{
  const out = stripHtmlComments('<!--a--><!--b--><!--c-->tail');
  assert.equal(out, 'tail');
  assert.ok(!out.includes('<!--'));
}

// decodeEntitiesOnce — 기본 엔티티
assert.equal(decodeEntitiesOnce('&amp;'), '&');
assert.equal(decodeEntitiesOnce('&lt;'), '<');
assert.equal(decodeEntitiesOnce('&gt;'), '>');
assert.equal(decodeEntitiesOnce('&quot;'), '"');
assert.equal(decodeEntitiesOnce('&#39;'), "'");
assert.equal(decodeEntitiesOnce('&apos;'), "'");
assert.equal(decodeEntitiesOnce('&nbsp;'), ' ');
assert.equal(decodeEntitiesOnce('&#160;'), ' ');
// 이중 디코딩 방지 — '&amp;lt;'는 '<'가 아니라 '&lt;' 문자열이어야 한다
assert.equal(decodeEntitiesOnce('&amp;lt;'), '&lt;');
assert.equal(decodeEntitiesOnce('&amp;amp;'), '&amp;');
// 미지 엔티티는 원문 유지
assert.equal(decodeEntitiesOnce('&copy;'), '&copy;');
// 대문자 엔티티도 디코딩
assert.equal(decodeEntitiesOnce('&AMP;'), '&');
assert.equal(decodeEntitiesOnce('&LT;'), '<');

// stripHtmlText — 전체 파이프라인
assert.equal(stripHtmlText('<div>공지 <b>중요</b></div><script>alert(1)</script>'), '공지 중요');
assert.equal(stripHtmlText('제목 &amp; 내용'), '제목 & 내용');
assert.equal(stripHtmlText('<p>줄1</p>\n\n<p>줄2</p>'), '줄1 줄2');
// 태그만 남은 입력은 빈 문자열
assert.equal(stripHtmlText('<div><span></span></div>'), '');
// 출력은 텍스트 전용 — 이중 디코딩으로 태그가 부활하면 안 된다
assert.equal(stripHtmlText('&amp;lt;script&amp;gt;'), '&lt;script&gt;');

console.log('html: pass');
