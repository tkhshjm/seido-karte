#!/usr/bin/env node
// 制度カルテ Web版デモ ビルドスクリプト（依存ゼロ）
// karte/*/​{meta.yaml, keieisha.md, shokuin.md} → site/ に静的HTMLを生成
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const KARTE = join(ROOT, 'karte');
const SITE = join(ROOT, 'site');

// ---------- mini YAML parser（仕様書のフラット形式限定） ----------
function parseMeta(text) {
  const meta = {};
  for (const line of text.split('\n')) {
    const m = line.match(/^(\w+):\s*(.+)$/);
    if (!m) continue;
    const [, key, raw] = m;
    if (raw.startsWith('[')) {
      try { meta[key] = JSON.parse(raw.replace(/'/g, '"')); } catch { meta[key] = []; }
    } else {
      meta[key] = raw.replace(/^"|"$/g, '');
    }
  }
  return meta;
}

// ---------- mini Markdown → HTML（仕様書テンプレの構造限定） ----------
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function inline(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}
function markerClass(text) {
  if (text.startsWith('✓')) return 'li-check';
  if (text.startsWith('✗')) return 'li-wrong';
  if (text.startsWith('○')) return 'li-right';
  return '';
}
function mdToHtml(md, { skipTitle = false } = {}) {
  const lines = md.split('\n');
  const out = [];
  let i = 0;
  let titleSkipped = !skipTitle;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === '') { i++; continue; }
    if (line.startsWith('# ')) {
      if (!titleSkipped) {
        titleSkipped = true;
        i++;
        // タイトル直後のサブタイトル段落もスキップ（ヘッダで表示済み）
        while (i < lines.length && lines[i].trim() === '') i++;
        if (i < lines.length && !lines[i].startsWith('#')) i++;
        continue;
      }
      out.push(`<h1>${inline(line.slice(2))}</h1>`); i++; continue;
    }
    if (line.startsWith('### ')) {
      const t = line.slice(4);
      const cls = t.startsWith('◎') ? 'h-good' : t.startsWith('△') ? 'h-bad' : '';
      out.push(`<h3 class="${cls}">${inline(t)}</h3>`); i++; continue;
    }
    if (line.startsWith('## ')) {
      out.push(`<h2>${inline(line.slice(3))}</h2>`); i++; continue;
    }
    if (line.trim() === '---') { out.push('<hr>'); i++; continue; }
    if (line.startsWith('|')) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith('|')) { rows.push(lines[i]); i++; }
      const cells = (r) => r.split('|').slice(1, -1).map((c) => c.trim());
      const head = cells(rows[0]);
      const body = rows.slice(2).map(cells);
      out.push('<table><thead><tr>' + head.map((c) => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>'
        + body.map((r) => '<tr>' + r.map((c) => `<td>${inline(c)}</td>`).join('') + '</tr>').join('')
        + '</tbody></table>');
      continue;
    }
    if (line.startsWith('- ')) {
      const items = [];
      while (i < lines.length && lines[i].startsWith('- ')) { items.push(lines[i].slice(2)); i++; }
      out.push('<ul>' + items.map((t) => `<li class="${markerClass(t)}">${inline(t)}</li>`).join('') + '</ul>');
      continue;
    }
    // 段落（連続行をまとめる）
    const para = [];
    while (i < lines.length && lines[i].trim() !== '' && !/^(#|\||- |---$)/.test(lines[i])) {
      para.push(lines[i]); i++;
    }
    const cls = para[0].startsWith('※') ? ' class="note"' : '';
    out.push(`<p${cls}>${para.map(inline).join('<br>')}</p>`);
  }
  return out.join('\n');
}

// ---------- 共通スタイル ----------
const CSS = `
:root { --navy:#1d3a5f; --navy2:#2b5384; --ink:#22303e; --line:#dde4ec; --bg:#f4f6f9; --accent:#c9a227; }
* { margin:0; padding:0; box-sizing:border-box; }
body { font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic",Meiryo,sans-serif; color:var(--ink); background:var(--bg); line-height:1.75; }
a { color:var(--navy2); text-decoration:none; }
.wrap { max-width:1080px; margin:0 auto; padding:0 20px; }
header.hero { background:linear-gradient(135deg,#183253,#2b5384); color:#fff; padding:36px 0 30px; }
header.hero .kicker { font-size:11px; letter-spacing:.35em; opacity:.75; text-transform:uppercase; }
header.hero h1 { font-size:30px; margin:6px 0 4px; }
header.hero .sub { font-size:14px; opacity:.9; }
header.hero .ver { font-size:12px; opacity:.7; margin-top:8px; }
.badge { display:inline-block; font-size:11px; padding:2px 10px; border-radius:999px; background:#eef2f7; color:var(--navy); border:1px solid var(--line); }
.badge.no { background:var(--navy); color:#fff; border:none; font-weight:600; }
main { padding:28px 0 60px; }
footer { border-top:1px solid var(--line); background:#fff; padding:18px 0; font-size:12px; color:#66788c; }
`;

const INDEX_CSS = CSS + `
.toolbar { display:flex; gap:12px; flex-wrap:wrap; align-items:center; margin-bottom:26px; }
.toolbar input { flex:1; min-width:240px; padding:10px 14px; border:1px solid var(--line); border-radius:8px; font-size:14px; background:#fff; }
.chip { cursor:pointer; user-select:none; font-size:12px; padding:5px 14px; border-radius:999px; border:1px solid var(--line); background:#fff; color:var(--ink); }
.chip.on { background:var(--navy); color:#fff; border-color:var(--navy); }
section.cat { margin-bottom:34px; }
section.cat > h2 { font-size:16px; color:var(--navy); border-left:4px solid var(--navy); padding-left:10px; margin-bottom:14px; }
.grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(300px,1fr)); gap:14px; }
.card { background:#fff; border:1px solid var(--line); border-radius:10px; padding:16px 18px; display:block; transition:box-shadow .15s,transform .15s; }
.card:hover { box-shadow:0 6px 18px rgba(29,58,95,.12); transform:translateY(-1px); }
.card .top { display:flex; gap:8px; align-items:center; margin-bottom:6px; }
.card h3 { font-size:15px; color:var(--ink); margin-bottom:4px; }
.card p { font-size:12px; color:#66788c; margin-bottom:10px; }
.card .tags { display:flex; gap:6px; flex-wrap:wrap; }
.hidden { display:none !important; }
`;

const DETAIL_CSS = CSS + `
header.hero .top { display:flex; gap:12px; align-items:center; margin-bottom:8px; }
.tabs { display:flex; gap:0; margin:26px 0 0; border-bottom:2px solid var(--navy); }
.tab { cursor:pointer; padding:10px 22px; font-size:14px; border:1px solid var(--line); border-bottom:none; border-radius:8px 8px 0 0; background:#e9edf3; color:#5a6b7e; margin-right:6px; }
.tab.on { background:var(--navy); color:#fff; border-color:var(--navy); font-weight:600; }
.pane { display:none; background:#fff; border:1px solid var(--line); border-top:none; border-radius:0 0 10px 10px; padding:26px 30px 34px; }
.pane.on { display:block; }
.pane h2 { font-size:15px; color:var(--navy); border-bottom:1px solid var(--line); padding-bottom:6px; margin:26px 0 10px; }
.pane h2:first-child { margin-top:0; }
.pane h3 { font-size:13.5px; margin:14px 0 6px; }
.pane h3.h-good { color:#1a7a4a; }
.pane h3.h-bad { color:#b3541e; }
.pane ul { padding-left:1.4em; margin:6px 0; }
.pane li { font-size:13.5px; margin:3px 0; }
.pane li.li-check { list-style:none; margin-left:-1.2em; color:var(--navy); font-weight:500; }
.pane li.li-wrong { list-style:none; margin-left:-1.2em; color:#a8322d; }
.pane li.li-right { list-style:none; margin-left:-1.2em; color:#1a7a4a; }
.pane p { font-size:13.5px; margin:6px 0; }
.pane p.note { font-size:12px; color:#66788c; }
.pane table { border-collapse:collapse; margin:10px 0; }
.pane th, .pane td { border:1px solid var(--line); padding:7px 16px; font-size:13px; text-align:center; }
.pane th { background:#f0f3f7; color:var(--navy); font-weight:600; }
.pane hr { border:none; border-top:1px dashed var(--line); margin:20px 0 12px; }
.related { margin-top:22px; }
.related a { display:inline-block; margin:0 8px 8px 0; font-size:13px; padding:6px 14px; background:#fff; border:1px solid var(--line); border-radius:8px; }
.backlink { display:inline-block; margin-top:18px; font-size:13px; }
.internal-note { background:#fdf6e6; border:1px solid #e8d59a; border-radius:8px; padding:10px 16px; font-size:12.5px; color:#7a6420; margin-bottom:18px; }
`;

// ---------- データ読み込み ----------
const entries = readdirSync(KARTE)
  .filter((d) => /^\d{3}-/.test(d))
  .sort()
  .map((dir) => {
    const p = join(KARTE, dir);
    return {
      dir,
      meta: parseMeta(readFileSync(join(p, 'meta.yaml'), 'utf8')),
      keieisha: readFileSync(join(p, 'keieisha.md'), 'utf8'),
      shokuin: readFileSync(join(p, 'shokuin.md'), 'utf8'),
    };
  });

const byNo = Object.fromEntries(entries.map((e) => [e.meta.no, e]));
const categories = [];
for (const e of entries) {
  const last = categories[categories.length - 1];
  if (!last || last.key !== e.meta.category) {
    categories.push({ key: e.meta.category, name: e.meta.category_name, items: [e] });
  } else last.items.push(e);
}
const effectTypes = [...new Set(entries.map((e) => e.meta.effect_type))];

// ---------- index.html ----------
const indexHtml = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><rect width=%22100%22 height=%22100%22 rx=%2218%22 fill=%22%231d3a5f%22/><text x=%2250%22 y=%2268%22 font-size=%2252%22 text-anchor=%22middle%22 fill=%22white%22 font-family=%22sans-serif%22>カ</text></svg>">
<title>制度カルテ｜法人版</title>
<style>${INDEX_CSS}</style></head><body>
<header class="hero"><div class="wrap">
  <div class="kicker">Tax Scheme Karte</div>
  <h1>制度カルテ｜法人版</h1>
  <div class="sub">実務で使える30の選択肢 — 経営者向け解説 ＋ 職員向け資料編</div>
  <div class="ver">Ver.1.0｜最終更新日 2026年7月23日</div>
</div></header>
<main><div class="wrap">
  <div class="toolbar">
    <input id="q" type="search" placeholder="制度名・キーワードで検索（例：社宅、共済、消費税）">
    ${effectTypes.map((t) => `<span class="chip" data-effect="${esc(t)}">${esc(t)}</span>`).join('')}
  </div>
  ${categories.map((c) => `
  <section class="cat" data-cat="${c.key}">
    <h2>${esc(c.key)}. ${esc(c.name)}</h2>
    <div class="grid">
      ${c.items.map((e) => `
      <a class="card" href="karte/${e.dir}.html"
         data-text="${esc(e.meta.no + ' ' + e.meta.title + ' ' + e.meta.subtitle + ' ' + c.name)}"
         data-effect="${esc(e.meta.effect_type)}">
        <div class="top"><span class="badge no">${e.meta.no}</span><span class="badge">${esc(e.meta.effect_type)}</span></div>
        <h3>${esc(e.meta.title)}</h3>
        <p>${esc(e.meta.subtitle)}</p>
        <div class="tags"><span class="badge">現金支出 ${esc(e.meta.cash_out)}</span><span class="badge">出口課税 ${esc(e.meta.exit_tax)}</span></div>
      </a>`).join('')}
    </div>
  </section>`).join('')}
</div></main>
<footer><div class="wrap">本資料は制度の概要をまとめたものです。実際の適用にあたっては、必ず担当者にご相談ください。（2026年7月現在の制度に基づく）<br>© 高橋創税理士事務所｜本文 <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.ja">CC BY-SA 4.0</a>｜<a href="https://github.com/tkhshjm/seido-karte">GitHubで誤りを指摘・提案する</a></div></footer>
<script>
const q = document.getElementById('q');
const chips = [...document.querySelectorAll('.chip')];
const cards = [...document.querySelectorAll('.card')];
let effect = null;
function apply() {
  const term = q.value.trim().toLowerCase();
  for (const c of cards) {
    const hitText = !term || c.dataset.text.toLowerCase().includes(term);
    const hitEffect = !effect || c.dataset.effect === effect;
    c.classList.toggle('hidden', !(hitText && hitEffect));
  }
  for (const s of document.querySelectorAll('section.cat')) {
    s.classList.toggle('hidden', [...s.querySelectorAll('.card')].every((c) => c.classList.contains('hidden')));
  }
}
q.addEventListener('input', apply);
for (const ch of chips) ch.addEventListener('click', () => {
  effect = effect === ch.dataset.effect ? null : ch.dataset.effect;
  chips.forEach((c) => c.classList.toggle('on', c.dataset.effect === effect));
  apply();
});
</script>
</body></html>`;

mkdirSync(join(SITE, 'karte'), { recursive: true });
writeFileSync(join(SITE, 'index.html'), indexHtml);

// ---------- 詳細ページ ----------
for (const e of entries) {
  const m = e.meta;
  const related = (m.related || [])
    .filter((no) => byNo[no])
    .map((no) => `<a href="${byNo[no].dir}.html">No.${no} ${esc(byNo[no].meta.title)}</a>`)
    .join('');
  const html = `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<link rel="icon" href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><rect width=%22100%22 height=%22100%22 rx=%2218%22 fill=%22%231d3a5f%22/><text x=%2250%22 y=%2268%22 font-size=%2252%22 text-anchor=%22middle%22 fill=%22white%22 font-family=%22sans-serif%22>カ</text></svg>">
<title>No.${m.no} ${esc(m.title)}｜制度カルテ 法人版</title>
<style>${DETAIL_CSS}</style></head><body>
<header class="hero"><div class="wrap">
  <div class="kicker">制度カルテ｜法人版 — ${esc(m.category)}. ${esc(m.category_name)}</div>
  <div class="top"><span class="badge no" style="font-size:14px;padding:4px 14px;">No.${m.no}</span><h1 style="font-size:26px;">${esc(m.title)}</h1></div>
  <div class="sub">${esc(m.subtitle)}</div>
  <div class="ver">効果の種類：${esc(m.effect_type)}｜現金支出：${esc(m.cash_out)}｜出口課税：${esc(m.exit_tax)}</div>
</div></header>
<main><div class="wrap">
  <div class="tabs">
    <div class="tab on" data-pane="keieisha">経営者向け解説</div>
    <div class="tab" data-pane="shokuin">職員向け資料編</div>
  </div>
  <div class="pane on" id="keieisha">${mdToHtml(e.keieisha, { skipTitle: true })}</div>
  <div class="pane" id="shokuin"><div class="internal-note">内部資料（顧客配布不可）。個別事案への適用は必ず最新の法令・通達を確認のこと。</div>${mdToHtml(e.shokuin, { skipTitle: true })}</div>
  ${related ? `<div class="related"><strong style="font-size:13px;">関連制度：</strong><br>${related}</div>` : ''}
  <a class="backlink" href="../index.html">← 一覧へ戻る</a>
</div></main>
<footer><div class="wrap">本資料は制度の概要をまとめたものです。実際の適用にあたっては、必ず担当者にご相談ください。（2026年7月現在の制度に基づく）｜制度カルテ 法人版 Ver.1.0</div></footer>
<script>
for (const t of document.querySelectorAll('.tab')) t.addEventListener('click', () => {
  document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x === t));
  document.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.id === t.dataset.pane));
});
</script>
</body></html>`;
  writeFileSync(join(SITE, 'karte', `${e.dir}.html`), html);
}

console.log(`built: ${entries.length} 制度 → ${SITE}`);
if (entries.length !== 30) console.warn(`WARNING: expected 30 制度, got ${entries.length}`);
