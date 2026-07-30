// 制度カルテ ビルド共通ライブラリ（依存ゼロ）
// build.mjs（Web版）と build-pdf.mjs（PDF版）が共用する。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const VERSION = '1.0';
export const UPDATED = '2026年7月23日';

// ---------- mini YAML parser（フラット形式限定） ----------
export function parseMeta(text) {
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

// ---------- mini Markdown → HTML（テンプレ構造限定） ----------
export const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export function inline(s) {
  return esc(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}
export function markerClass(text) {
  if (text.startsWith('✓')) return 'li-check';
  if (text.startsWith('✗')) return 'li-wrong';
  if (text.startsWith('○')) return 'li-right';
  return '';
}
export function mdToHtml(md, { skipTitle = false } = {}) {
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

// ---------- セクション分割（PDF版のカードレイアウト用） ----------
// md を「## 見出し」単位に分割する。先頭の「# タイトル」とサブタイトル行は無視
// （ヘッダはmeta.yamlから描画する）。「---」以降は kanri（更新管理ブロック）として分離。
export function splitSections(md) {
  const lines = md.split('\n');
  const sections = [];
  let kanri = null;
  let current = null;
  let inKanri = false;
  for (const line of lines) {
    if (line.trim() === '---') { inKanri = true; kanri = []; continue; }
    if (inKanri) { kanri.push(line); continue; }
    if (line.startsWith('## ')) {
      current = { heading: line.slice(3), body: [] };
      sections.push(current);
      continue;
    }
    if (line.startsWith('# ')) { current = null; continue; }
    if (current) current.body.push(line);
    // タイトル直下のサブタイトル行は current が無いので自然に捨てられる
  }
  return {
    sections: sections.map((s) => ({ heading: s.heading, html: mdToHtml(s.body.join('\n')) })),
    kanriHtml: kanri ? mdToHtml(kanri.join('\n')) : null,
  };
}

// ---------- データ読み込み ----------
export function loadEntries(karteDir) {
  return readdirSync(karteDir)
    .filter((d) => /^\d{3}-/.test(d))
    .sort()
    .map((dir) => {
      const p = join(karteDir, dir);
      return {
        dir,
        meta: parseMeta(readFileSync(join(p, 'meta.yaml'), 'utf8')),
        keieisha: readFileSync(join(p, 'keieisha.md'), 'utf8'),
        shokuin: readFileSync(join(p, 'shokuin.md'), 'utf8'),
      };
    });
}

export function groupByCategory(entries) {
  const categories = [];
  for (const e of entries) {
    const last = categories[categories.length - 1];
    if (!last || last.key !== e.meta.category) {
      categories.push({ key: e.meta.category, name: e.meta.category_name, items: [e] });
    } else last.items.push(e);
  }
  return categories;
}
