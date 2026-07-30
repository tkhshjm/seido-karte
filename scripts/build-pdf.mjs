#!/usr/bin/env node
// 制度カルテ PDF版ビルドスクリプト
// karte/ の md + meta.yaml から印刷用HTML（A4・61ページ）を生成し、
// ヘッドレスChromeでPDF化する。Node本体以外の依存なし（PDF化のみChromeを使用）。
//
//   node scripts/build-pdf.mjs              # dist/seido-karte-hojin-v<VER>.pdf を生成
//   node scripts/build-pdf.mjs --html-only  # dist/print.html まで（Chrome不要）
//   CHROME_BIN=/path/to/chrome node scripts/build-pdf.mjs  # Chromeの場所を指定
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { esc, splitSections, loadEntries, groupByCategory, VERSION, UPDATED } from './lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const KARTE = join(ROOT, 'karte');
const DIST = join(ROOT, 'dist');

const entries = loadEntries(KARTE);
const categories = groupByCategory(entries);

// ---------- 印刷用CSS ----------
const CSS = `
:root {
  --navy:#1d3a5f; --navy2:#2b5384; --slate:#555f6b; --slate2:#6b7480;
  --ink:#22303e; --line:#d8dfe8; --muted:#66788c;
}
* { margin:0; padding:0; box-sizing:border-box; }
html, body { background:#fff; }
body { font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans CJK JP","Noto Sans JP",Meiryo,sans-serif; color:var(--ink); line-height:1.6; font-size:9px; }
@page { size: A4; margin: 0; }
.sheet { width:210mm; min-height:297mm; padding:9mm 11mm 15mm; position:relative; page-break-after:always; }
.sheet:last-child { page-break-after:auto; }

/* ---- ヘッダ ---- */
header.band { border-radius:8px; color:#fff; padding:12px 18px 12px; margin-bottom:9px; position:relative; }
.keieisha header.band { background:linear-gradient(135deg,#183253,#2b5384); }
.shokuin header.band { background:linear-gradient(135deg,#454e59,#6b7480); }
header.band .kicker { font-size:7.5px; opacity:.85; letter-spacing:.08em; margin-bottom:3px; }
header.band h1 { font-size:19px; line-height:1.3; }
header.band .sub { font-size:9px; opacity:.9; margin-top:2px; }
header.band .no { position:absolute; top:10px; right:14px; text-align:center; background:rgba(255,255,255,.14); border:1px solid rgba(255,255,255,.35); border-radius:6px; padding:3px 10px 4px; }
header.band .no .cap { display:block; font-size:6.5px; letter-spacing:.25em; opacity:.85; }
header.band .no b { font-size:15px; font-weight:600; letter-spacing:.06em; }

/* ---- 結論ボックス ---- */
.conclusion { border:1.5px solid var(--navy); background:#eef4fb; border-radius:7px; padding:7px 12px; margin-bottom:9px; }
.conclusion h2 { font-size:9.5px; color:var(--navy); margin-bottom:2px; }
.conclusion ul { list-style:none; }
.conclusion li { font-size:9.5px; font-weight:500; color:var(--navy); margin:1px 0; }

/* ---- 2カラム＋カード ---- */
.cols { display:grid; grid-template-columns:1fr 1fr; gap:9px; align-items:start; }
.col { display:flex; flex-direction:column; gap:9px; }
.card { border:1px solid var(--line); border-radius:7px; background:#fff; padding:7px 11px 8px; }
.card > h2 { font-size:9.5px; color:var(--navy); border-bottom:1px solid var(--line); padding-bottom:3px; margin-bottom:4px; }
.shokuin .card > h2 { color:#3d4650; }
.card h3 { font-size:9px; margin:4px 0 2px; }
.card h3.h-good { color:#1a7a4a; }
.card h3.h-bad { color:#b3541e; }
.card ul { padding-left:1.35em; }
.card li { font-size:9px; margin:1.5px 0; }
.card li.li-check { list-style:none; margin-left:-1.15em; color:var(--navy); font-weight:500; }
.card li.li-wrong { list-style:none; margin-left:-1.15em; color:#a8322d; }
.card li.li-right { list-style:none; margin-left:-1.15em; color:#1a7a4a; }
.card p { font-size:9px; margin:2px 0; }
.card p.note { font-size:8px; color:var(--muted); }

/* ---- ④税務効果カード ---- */
.card.tax { background:#fdf7ec; border-color:#e5c990; }
.card.tax > h2 { color:#8a6414; border-color:#e5c990; }
.card.tax table { width:100%; border-collapse:separate; border-spacing:5px 0; margin:3px -5px 4px; }
.card.tax th { font-size:7.5px; color:#8a6414; font-weight:500; padding:2px 0 0; }
.card.tax td { font-size:11px; font-weight:600; text-align:center; background:#fff; border:1px solid #e5c990; border-radius:5px; padding:4px 2px; }
.card.tax th { text-align:center; }

/* ---- 職員向け 更新管理 ---- */
.kanri { border:1.2px dashed #9aa5b1; border-radius:6px; padding:6px 11px; }
.kanri p { font-size:8.5px; margin:1px 0; }
.kanri p.note { color:var(--muted); font-size:8px; }
.kanri hr { display:none; }

/* ---- フッタ ---- */
footer.foot { position:absolute; left:11mm; right:11mm; bottom:7mm; display:flex; justify-content:space-between; align-items:flex-end; gap:16px; border-top:.5px solid var(--line); padding-top:4px; }
footer.foot .l { font-size:7.5px; color:var(--muted); }
footer.foot .r { font-size:7.5px; color:var(--muted); text-align:right; white-space:nowrap; }

/* ---- 表紙 ---- */
.cover .hero { background:linear-gradient(135deg,#183253,#2b5384); color:#fff; border-radius:10px; padding:26px 30px 24px; margin-bottom:14px; }
.cover .hero .kicker { font-size:9px; letter-spacing:.35em; opacity:.75; margin-bottom:8px; }
.cover .hero h1 { font-size:30px; margin-bottom:8px; }
.cover .hero p { font-size:11px; opacity:.92; margin:2px 0; }
.cover .hero .ver { font-size:9.5px; opacity:.75; margin-top:6px; }
.cover .toc { display:grid; grid-template-columns:1fr 1fr; gap:0 26px; align-items:start; }
.cover .cat { margin-bottom:12px; break-inside:avoid; }
.cover .cat h2 { font-size:10.5px; color:var(--navy); border-left:3.5px solid var(--navy); padding-left:8px; margin-bottom:5px; }
.cover .cat .row { display:flex; gap:10px; font-size:9.5px; border-bottom:.5px solid var(--line); padding:3px 2px 3px 6px; }
.cover .cat .row .n { color:var(--navy2); font-weight:600; letter-spacing:.04em; }
.cover .note { border:1px solid var(--line); border-radius:7px; padding:8px 14px; font-size:8.5px; color:var(--muted); margin-top:6px; }
`;

// ---------- 制度1件 → 2ページ ----------
const FOOT_K = '本資料は制度の概要をまとめたものです。実際の適用にあたっては、必ず担当者にご相談ください。（2026年7月現在の制度に基づく）';
const FOOT_S = '内部資料（顧客配布不可）。個別事案への適用は必ず最新の法令・通達を確認のこと。';

function cards(sections) {
  return sections.map((s) => {
    const isTax = s.heading.startsWith('④');
    return `<div class="card${isTax ? ' tax' : ''}"><h2>${esc(s.heading)}</h2>${s.html}</div>`;
  }).join('');
}

function sheet(kind, m, bodyHtml) {
  const kicker = kind === 'keieisha'
    ? `制度カルテ｜経営者向け ― ${esc(m.category)}. ${esc(m.category_name)}`
    : `制度カルテ｜職員向け 資料編 ― ${esc(m.category)}. ${esc(m.category_name)}`;
  const sub = kind === 'keieisha' ? esc(m.subtitle) : '実務処理・根拠条文・調査対応のための内部資料';
  const foot = kind === 'keieisha' ? FOOT_K : FOOT_S;
  return `<section class="sheet ${kind}">
<header class="band">
  <div class="kicker">${kicker}</div>
  <h1>${esc(m.title)}</h1>
  <div class="sub">${sub}</div>
  <div class="no"><span class="cap">NO.</span><b>${m.no}</b></div>
</header>
${bodyHtml}
<footer class="foot"><span class="l">${foot}</span><span class="r">制度カルテ｜法人版 Ver.${VERSION}<br>${UPDATED}現在</span></footer>
</section>`;
}

function keieishaSheet(e) {
  const { sections } = splitSections(e.keieisha);
  const conclusion = sections.find((s) => s.heading.startsWith('この制度は'));
  const rest = sections.filter((s) => s !== conclusion);
  const leftN = Math.floor(rest.length / 2);
  const body = `
${conclusion ? `<div class="conclusion"><h2>${esc(conclusion.heading)}</h2>${conclusion.html}</div>` : ''}
<div class="cols">
  <div class="col">${cards(rest.slice(0, leftN))}</div>
  <div class="col">${cards(rest.slice(leftN))}</div>
</div>`;
  return sheet('keieisha', e.meta, body);
}

function shokuinSheet(e) {
  const { sections, kanriHtml } = splitSections(e.shokuin);
  const leftN = Math.ceil(sections.length / 2);
  const body = `
<div class="cols">
  <div class="col">${cards(sections.slice(0, leftN))}</div>
  <div class="col">${cards(sections.slice(leftN))}${kanriHtml ? `<div class="kanri">${kanriHtml}</div>` : ''}</div>
</div>`;
  return sheet('shokuin', e.meta, body);
}

// ---------- 表紙（目次） ----------
function coverSheet() {
  const toc = categories.map((c) => `
<div class="cat"><h2>${esc(c.key)}. ${esc(c.name)}</h2>
${c.items.map((e) => `<div class="row"><span class="n">${e.meta.no}</span><span>${esc(e.meta.title)}</span></div>`).join('')}
</div>`).join('');
  return `<section class="sheet cover">
<div class="hero">
  <div class="kicker">TAX SCHEME KARTE</div>
  <h1>制度カルテ｜法人版</h1>
  <p>実務で使える${entries.length}の選択肢</p>
  <p>経営者向け解説 ＋ 職員向け資料編</p>
  <div class="ver">Ver.${VERSION}｜最終更新日 ${UPDATED}</div>
</div>
<div class="toc">${toc}</div>
<div class="note">各制度は「経営者向け解説」「職員向け資料編」の2ページ構成です。記載内容は2026年7月現在の制度に基づきます。条文番号・適用期限等は適用時に最新の法令で確認してください。</div>
</section>`;
}

// ---------- HTML組み立て ----------
const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><title>制度カルテ｜法人版 Ver.${VERSION}</title>
<style>${CSS}</style></head><body>
${coverSheet()}
${entries.map((e) => keieishaSheet(e) + '\n' + shokuinSheet(e)).join('\n')}
</body></html>`;

mkdirSync(DIST, { recursive: true });
const htmlPath = join(DIST, 'print.html');
writeFileSync(htmlPath, html);
console.log(`print html: ${htmlPath}（表紙1 + ${entries.length}制度×2 = ${1 + entries.length * 2}ページ想定）`);

if (process.argv.includes('--html-only')) process.exit(0);

// ---------- Chrome で PDF 化 ----------
function findChrome() {
  if (process.env.CHROME_BIN) return process.env.CHROME_BIN;
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
  ];
  for (const c of candidates) if (existsSync(c)) return c;
  throw new Error('Chrome が見つかりません。CHROME_BIN で指定してください。');
}

const pdfPath = join(DIST, `seido-karte-hojin-v${VERSION}.pdf`);
execFileSync(findChrome(), [
  '--headless=new', '--disable-gpu', '--no-sandbox',
  '--no-pdf-header-footer', '--virtual-time-budget=4000',
  `--print-to-pdf=${pdfPath}`,
  pathToFileURL(htmlPath).href,
], { stdio: 'pipe' });

// ページ数検証（min-height方式なので、あふれた制度があるとページが増えて検出できる）
const expected = 1 + entries.length * 2;
const counts = [...readFileSync(pdfPath).toString('latin1').matchAll(/\/Count (\d+)/g)].map((m) => Number(m[1]));
const pages = Math.max(...counts, 0);
console.log(`pdf: ${pdfPath}（${pages}ページ）`);
if (pages !== expected) {
  console.error(`WARNING: 想定${expected}ページに対し${pages}ページ。内容があふれた制度があります。`);
  process.exit(2);
}
