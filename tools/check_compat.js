// iOS 12 사파리(Safari 12) 호환 검사 — 배포 전에 실행: node tools/check_compat.js
// 1) site/js/*.js 를 ES2018 문법으로 읽어 본다 (?. ?? catch{} 등 새 문법이 있으면 실패)
// 2) Safari 12 에 없는 API·CSS 를 찾는다
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');

const site = path.join(__dirname, '..');
let bad = 0;
const report = (file, line, msg) => { bad++; console.log(`✗ ${path.relative(site, file)}:${line}  ${msg}`); };
const lineOf = (src, idx) => src.slice(0, idx).split('\n').length;

// ---------- JS ----------
const JS_BANNED = [
  [/\(\?<[=!]/g, '정규식 lookbehind (Safari 16.4)'],
  [/\.replaceAll\(/g, 'String.replaceAll (Safari 13.1)'],
  [/\.matchAll\(/g, 'String.matchAll (Safari 13)'],
  [/\.at\(-?\d/g, 'Array.at (Safari 15.4)'],
  [/structuredClone\(/g, 'structuredClone (Safari 15.4)'],
  [/\.replaceChildren\(/g, 'replaceChildren (Safari 14)'],
  [/Object\.fromEntries\(/g, 'Object.fromEntries (Safari 12.1)'],
  [/Promise\.allSettled\(/g, 'Promise.allSettled (Safari 13)'],
  [/\bglobalThis\b/g, 'globalThis (Safari 12.1)'],
  [/\.onpointer\w+\s*=/g, 'onpointer… 속성 — addEventListener 로 (compat.js 가 만든 이벤트를 받도록)'],
  [/createElement\('dialog'\)/g, "dialog 직접 생성 — window.makeDialog() 사용"],
];
for (const name of fs.readdirSync(path.join(site, 'js'))) {
  const file = path.join(site, 'js', name);
  const src = fs.readFileSync(file, 'utf8');
  try { acorn.parse(src, { ecmaVersion: 2018, sourceType: 'script' }); }
  catch (e) { report(file, e.loc ? e.loc.line : '?', `ES2018 문법 아님: ${e.message}`); }
  for (const [re, msg] of JS_BANNED) {
    if (name === 'compat.js' && /dialog/.test(msg)) continue;
    for (const m of src.matchAll(re)) report(file, lineOf(src, m.index), msg);
  }
}

// ---------- CSS ----------
const CSS_BANNED = [
  [/(^|[;{\s])inset\s*:/g, 'inset (Safari 14.1) — top/right/bottom/left 로'],
  [/(^|[;{\s])(translate|scale|rotate)\s*:/g, '개별 transform 속성 (Safari 14.1) — transform 으로'],
  [/aspect-ratio\s*:/g, 'aspect-ratio (Safari 15)'],
  [/:(is|where|has)\(/g, ':is/:where/:has (Safari 14+)'],
  [/\d(dvh|svh|lvh)\b/g, 'dvh/svh 단위 (Safari 15.4)'],
];
// clamp()·color-mix() 는 같은 규칙 안에 앞선 대체값이 있어야 한다
const NEEDS_FALLBACK = [[/clamp\(/, 'clamp() (Safari 13.1)'], [/color-mix\(/, 'color-mix() (Safari 16.2)']];
for (const name of fs.readdirSync(path.join(site, 'css'))) {
  const file = path.join(site, 'css', name);
  const src = fs.readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  for (const [re, msg] of CSS_BANNED) for (const m of src.matchAll(re)) report(file, lineOf(src, m.index), msg);
  src.split('\n').forEach((ln, i) => {
    for (const [re, msg] of NEEDS_FALLBACK) {
      const m = ln.match(new RegExp(`([\\w-]+)\\s*:\\s*[^;]*${re.source}`));
      if (m && !new RegExp(`${m[1]}\\s*:[^;]*;\\s*${m[1]}\\s*:[^;]*${re.source}`).test(ln)) report(file, i + 1, `${msg} — 앞에 대체값 필요`);
    }
  });
}

// ---------- HTML ----------
const html = fs.readFileSync(path.join(site, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
if (scripts[0] !== 'js/compat.js') { bad++; console.log('✗ index.html  js/compat.js 를 가장 먼저 불러와야 해요'); }

console.log(bad ? `\n문제 ${bad}개` : '✓ Safari 12 호환 검사 통과');
process.exit(bad ? 1 : 0);
