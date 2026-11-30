// 졸업부기 브랜드 자산 생성 — assets/logo-src.svg의 글리프를 추출해
// favicon/PWA/스토어/스플래시/OG 전체를 sharp로 렌더링한다.
// 실행: node scripts/_gen_brand_assets.mjs (npm run cap:assets 전에 실행)
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const NAVY = '#012461';
const PAPER = '#f7f9fc';
const INK = '#17243a';

const master = readFileSync('assets/logo-src.svg', 'utf8');
const glyphMatch = master.match(/<g transform="[^"]*">([\s\S]*?)<\/g>/);
if (!glyphMatch) throw new Error('logo-src.svg에서 글리프 그룹을 찾지 못했습니다');
const GLYPH = glyphMatch[1];

// 글리프 스케일 래퍼 — viewBox 64 기준, 중심 (32,32)
const glyphAt = (scale) =>
  `<g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${GLYPH}</g>`;

const tileSvg = (rx, glyphScale = 0.86) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${rx}" fill="${NAVY}"/>
  <g transform="translate(32 33) scale(${glyphScale}) translate(-32 -33)">${GLYPH}</g>
</svg>`;

const fgSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  ${glyphAt(0.78)}
</svg>`;

const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" fill="${NAVY}"/>
  ${glyphAt(0.72)}
</svg>`;

function splashSvg(bg, useTile, fg) {
  // 2732x2732 — 타일(또는 글리프)을 중앙보다 살짝 위에, 아래 앱 이름
  const s = 860;
  const x = (2732 - s) / 2;
  const y = Math.round(2732 * 0.5 - s * 0.62);
  const inner = useTile
    ? `<g transform="translate(${x} ${y}) scale(${s / 64})">
        <rect width="64" height="64" rx="14" fill="${NAVY}"/>
        <g transform="translate(32 33) scale(0.86) translate(-32 -33)">${GLYPH}</g>
      </g>`
    : `<g transform="translate(${x} ${y}) scale(${s / 64})">${glyphAt(0.86)}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="2732" height="2732" viewBox="0 0 2732 2732">
  <rect width="2732" height="2732" fill="${bg}"/>
  ${inner}
  <text x="1366" y="${y + s + 260}" font-family="Malgun Gothic" font-size="150" font-weight="700" fill="${fg}" text-anchor="middle">졸업부기</text>
</svg>`;
}

const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="${NAVY}"/>
  <g transform="translate(96 203) scale(3.5)">
    <rect width="64" height="64" rx="14" fill="#ffffff" fill-opacity="0.08"/>
    <g transform="translate(32 33) scale(0.86) translate(-32 -33)">${GLYPH}</g>
  </g>
  <text x="376" y="296" font-family="Malgun Gothic" font-size="76" font-weight="700" fill="#ffffff">졸업부기</text>
  <text x="376" y="372" font-family="Malgun Gothic" font-size="36" fill="#9aa7c7">졸업 요건, 모아서 분석해드려요</text>
</svg>`;

const render = (svg, size, out) =>
  sharp(Buffer.from(svg), { density: 300 }).resize(size, size).png().toFile(out);

// 벡터 자산 — 마스터 그대로 (라운딩 타일)
writeFileSync('public/favicon.svg', readFileSync('assets/logo-src.svg'));
writeFileSync('public/logo.svg', readFileSync('assets/logo-src.svg'));
writeFileSync('public/logo-mark.svg', readFileSync('assets/logo-src.svg'));

// PWA/터치 아이콘 — 전면 네이비 정사각(rx=0), OS가 마스킹
await render(tileSvg(0), 192, 'public/icons/icon-192.png');
await render(tileSvg(0), 512, 'public/icons/icon-512.png');
await render(maskableSvg, 512, 'public/icons/icon-maskable-512.png');
await render(tileSvg(0), 180, 'public/apple-touch-icon.png');
await sharp(Buffer.from(ogSvg), { density: 150 }).resize(1200, 630).png().toFile('public/og.png');

// Capacitor 커스텀 모드 원본 — npm run cap:assets가 ios/android로 전개
await render(tileSvg(0), 1024, 'assets/icon-only.png');
await render(fgSvg, 1024, 'assets/icon-foreground.png');
await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="${NAVY}"/></svg>`))
  .resize(1024, 1024).png().toFile('assets/icon-background.png');
await sharp(Buffer.from(splashSvg(PAPER, true, INK)), { density: 150 }).resize(2732, 2732).png().toFile('assets/splash.png');
await sharp(Buffer.from(splashSvg(NAVY, false, '#ffffff')), { density: 150 }).resize(2732, 2732).png().toFile('assets/splash-dark.png');

console.log('brand assets generated — favicon/logo SVG, PWA icons, og, assets/* (capacitor)');
