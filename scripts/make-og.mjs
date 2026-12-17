// 링크 썸네일(og.png) 만들기: scripts/og.svg → public/og.png (1200×630)
// 실행: npm run og
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const svg = readFileSync(new URL('./og.svg', import.meta.url), 'utf8');
const png = new Resvg(svg, {
  fitTo: { mode: 'width', value: 1200 },
  font: { loadSystemFonts: true, defaultFontFamily: 'Malgun Gothic' },
}).render().asPng();
writeFileSync(new URL('../public/og.png', import.meta.url), png);
console.log(`public/og.png ${Math.round(png.length / 1024)}KB`);
