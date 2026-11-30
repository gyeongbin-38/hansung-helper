import assert from 'node:assert/strict';
import { deptPageMatches } from '../lib/data/dept-pages.ts';

// 정확 일치
assert.equal(deptPageMatches('AI응용학과', 'AI응용학과', null), true);
// 공백 정규화 — 수집 라벨·사용자 표기 양쪽의 공백 차이 흡수
assert.equal(deptPageMatches('AI 응용 학과', 'AI응용학과', null), true);
assert.equal(deptPageMatches('AI응용학과', 'AI 응용학과', null), true);
// 빈 라벨은 절대 매칭 안 됨
assert.equal(deptPageMatches('', 'AI응용학과', null), false);
assert.equal(deptPageMatches('   ', 'AI응용학과', ['AI응용학과']), false);
// pool 없으면 사용자 학과 정확 일치만
assert.equal(deptPageMatches('모바일소프트웨어트랙', 'AI응용학과', null), false);
// 비매칭
assert.equal(deptPageMatches('전자정보공학과', 'AI응용학과', null), false);

// pool 멤버 정확 일치
assert.equal(deptPageMatches('모바일소프트웨어트랙', 'AI응용학과', ['AI응용학과', '모바일소프트웨어트랙']), true);
// 트랙 접미 양방향 — 라벨에 없고 pool에 있음
assert.equal(deptPageMatches('모바일소프트웨어', 'AI응용학과', ['모바일소프트웨어트랙']), true);
// 트랙 접미 양방향 — 라벨에 있고 pool에 없음
assert.equal(deptPageMatches('모바일소프트웨어트랙', 'AI응용학과', ['모바일소프트웨어']), true);
// pool 멤버의 공백 차이도 흡수
assert.equal(deptPageMatches('모바일 소프트웨어 트랙', 'AI응용학과', ['모바일소프트웨어트랙']), true);
// pool에 없으면 불일치
assert.equal(deptPageMatches('빅데이터트랙', 'AI응용학과', ['모바일소프트웨어트랙']), false);
// 빈 pool은 null과 같게 동작
assert.equal(deptPageMatches('모바일소프트웨어트랙', 'AI응용학과', []), false);
// 사용자 학과 정확 일치는 pool과 무관하게 성립
assert.equal(deptPageMatches('AI응용학과', 'AI응용학과', []), true);

console.log('dept-pages: pass');
