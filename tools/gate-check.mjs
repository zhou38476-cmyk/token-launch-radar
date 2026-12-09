// Simulates the kit's 7 gate checks against an output directory + the sealed snapshot.
// Usage: node tools/gate-check.mjs [out-dir] [snapshot.json]
// Exit 0 when every gate passes, 1 otherwise. This is a local simulation of the
// sealed scorer (RULES.txt, "## The gate"); the real gate runs on make.fun.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { buildDossier } from '../vendor/makefun-board.ts';

const outDir = process.argv[2] ?? 'out';
const snapFile = process.argv[3] ?? '/tmp/kit-extract/token-radar-01-kit/input/snapshot.json';
const snapshot = JSON.parse(readFileSync(snapFile, 'utf8'));
const snapSlugs = new Set(snapshot.protocols.map((p) => p.slug));
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} — ${detail}`);
}

function walk(dir, rel = '') {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = rel === '' ? e.name : `${rel}/${e.name}`;
    if (e.isDirectory()) out.push(...walk(join(dir, e.name), p));
    else if (e.isFile()) out.push(p);
  }
  return out.sort();
}

function pngSize(buf) {
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), type: 'png' };
}

function jpegSize(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null;
    const marker = buf[i + 1];
    const len = buf.readUInt16BE(i + 2);
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7), type: 'jpeg' };
    }
    i += 2 + len;
  }
  return null;
}

// 1. dashboard_files
{
  const dashDir = join(outDir, 'dashboard');
  let detail = '';
  let ok = true;
  if (!existsSync(join(dashDir, 'index.html'))) { ok = false; detail = 'no dashboard/index.html'; }
  const files = existsSync(dashDir) ? walk(dashDir) : [];
  const bytes = files.reduce((n, f) => n + statSync(join(dashDir, f)).size, 0);
  if (files.length > 400) { ok = false; detail = `${files.length} files, over 400`; }
  if (bytes > 4 * 1024 * 1024) { ok = false; detail = `${bytes} bytes, over 4 MiB`; }
  if (!files.some((f) => f.endsWith('.css'))) { ok = false; detail = 'no .css file'; }
  if (!files.some((f) => f.endsWith('.js'))) { ok = false; detail = 'no .js file'; }
  for (const f of files) {
    const base = f.split('/').pop();
    if (!PLAIN_NAME.test(base)) { ok = false; detail = `${f}: bad file name`; break; }
    if (f.split('/').some((part) => part.startsWith('.'))) { ok = false; detail = `${f}: dot-directory`; break; }
    const text = readFileSync(join(dashDir, f), 'utf8');
    if (f.endsWith('.html')) {
      const attrs = [...text.matchAll(/(?:href|src|action|poster|cite|data|background)\s*=\s*["']([^"']*)["']/gi)];
      const bad = attrs.find((m) => /^https?:\/\//i.test(m[1]));
      if (bad) { ok = false; detail = `${f}: attribute names ${bad[1]}`; break; }
      const style = text.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) ?? [];
      if (style.some((s) => /https?:\/\//i.test(s))) { ok = false; detail = `${f}: <style> names a network address`; break; }
      const inline = text.match(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi) ?? [];
      if (inline.some((s) => /\bimport\s*\(?\s*["']https?:\/\//i.test(s))) { ok = false; detail = `${f}: inline script imports a network address`; break; }
    }
    if (f.endsWith('.css') && /https?:\/\//i.test(text)) { ok = false; detail = `${f}: CSS names a network address`; break; }
    if ((f.endsWith('.js') || f.endsWith('.mjs')) && /(?:from\s+["']|import\s*\(?\s*["']|require\s*\(\s*["']|import\s+["'])(https?:\/\/[^"']*)/i.test(text)) {
      ok = false; detail = `${f}: JS import names a network address`; break;
    }
  }
  if (ok) detail = `${files.length} files, ${bytes} bytes, index.html + css + js present, no network address in attributes/style/imports`;
  check('dashboard_files', ok, detail);
}

// 2. board_file + 3. sorted_by_value + 4. coverage + 5. farm_steps
const boardPath = join(outDir, 'board.json');
const boardBytes = statSync(boardPath).size;
const board = JSON.parse(readFileSync(boardPath, 'utf8'));
const rows = Array.isArray(board) ? board : board.rows;
{
  let ok = true;
  let detail = '';
  if (!Array.isArray(rows)) { ok = false; detail = 'rows is not an array'; }
  else if (rows.length < 100 || rows.length > 4000) { ok = false; detail = `${rows.length} rows, outside 100-4000`; }
  else if (boardBytes > 8 * 1024 * 1024) { ok = false; detail = `${boardBytes} bytes, over 8 MiB`; }
  else {
    const seen = new Set();
    for (const r of rows) {
      if (!snapSlugs.has(r.slug)) { ok = false; detail = `slug ${r.slug} is not in the snapshot`; break; }
      if (seen.has(r.slug)) { ok = false; detail = `slug ${r.slug} appears twice`; break; }
      seen.add(r.slug);
      if (typeof r.name !== 'string' || r.name.length === 0) { ok = false; detail = `${r.slug}: empty name`; break; }
      if (!Number.isSafeInteger(r.rank) || r.rank <= 0) { ok = false; detail = `${r.slug}: bad rank`; break; }
      if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
        ok = false; detail = `${r.slug}: bad implied value`; break;
      }
      if (!Array.isArray(r.farm_steps)) { ok = false; detail = `${r.slug}: farm_steps is not an array`; break; }
    }
    if (ok && rows.length >= 2 && rows.every((r) => r.implied_value_usd === rows[0].implied_value_usd)) {
      ok = false; detail = 'all rows share one implied value';
    }
  }
  if (ok) detail = `${rows.length} rows, ${boardBytes} bytes, every slug in the snapshot`;
  check('board_file', ok, detail);
}
{
  const ranks = rows.map((r) => r.rank).sort((a, b) => a - b);
  let ok = true;
  let detail = '';
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) { ok = false; detail = `rank ${i + 1} is ${ranks[i]}`; break; }
  if (ok) {
    const byRank = [...rows].sort((a, b) => a.rank - b.rank);
    for (let i = 1; i < byRank.length; i++) {
      if (byRank[i].implied_value_usd > byRank[i - 1].implied_value_usd) { ok = false; detail = `rank ${i + 1} outranks rank ${i}`; break; }
    }
  }
  if (ok) detail = `ranks exactly 1..${rows.length}, implied value never rises with rank`;
  check('sorted_by_value', ok, detail);
}
{
  const have = new Set(rows.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !have.has(s));
  check('coverage', missing.length === 0, missing.length === 0
    ? `all ${snapshot.watchlist.length} watchlist slugs present`
    : `missing ${missing.length}: ${missing.slice(0, 5).join(', ')}`);
}
{
  let ok = true;
  let detail = '';
  for (const r of rows) {
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) { ok = false; detail = `${r.slug}: ${r.farm_steps.length} steps`; break; }
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) { ok = false; detail = `${r.slug}: step of ${t.length} chars`; break; }
    }
    if (!ok) break;
  }
  if (ok) detail = `all ${rows.length} rows carry 3-12 steps of 20-600 chars`;
  check('farm_steps', ok, detail);
}

// 6. screenshots
{
  const shotsDir = join(outDir, 'screenshots');
  const names = existsSync(shotsDir)
    ? readdirSync(shotsDir, { withFileTypes: true }).filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name).sort()
    : [];
  let ok = true;
  let detail = '';
  if (names.length < 3 || names.length > 4) { ok = false; detail = `${names.length} images, need 3-4`; }
  const dims = [];
  for (const name of names) {
    if (!PLAIN_NAME.test(name)) { ok = false; detail = `${name}: bad image name`; break; }
    const buf = readFileSync(join(shotsDir, name));
    if (buf.length > 512 * 1024) { ok = false; detail = `${name}: ${buf.length} bytes, over 512 KiB`; break; }
    const size = pngSize(buf) ?? jpegSize(buf);
    if (!size) { ok = false; detail = `${name}: not a whole PNG or JPEG`; break; }
    dims.push(`${name} ${size.w}x${size.h} ${buf.length}B`);
    if (Math.max(size.w, size.h) > 1440) { ok = false; detail = `${name}: long side ${Math.max(size.w, size.h)} over 1440`; break; }
    if (Math.min(size.w, size.h) < 800) { ok = false; detail = `${name}: short side ${Math.min(size.w, size.h)} under 800`; break; }
  }
  if (ok) detail = dims.join('; ');
  check('screenshots', ok, detail);
}

// 7. dossier_matches
{
  let ok = true;
  let detail = '';
  const dossierPath = join(outDir, 'dossier.json');
  if (!existsSync(dossierPath)) { ok = false; detail = 'no dossier.json'; }
  else {
    const have = readFileSync(dossierPath);
    let rebuilt;
    try {
      rebuilt = buildDossier(outDir, { text_max_bytes: 65536 });
    } catch (err) {
      ok = false; detail = `buildDossier refuses: ${err.message}`;
    }
    if (rebuilt) {
      if (!have.equals(Buffer.from(rebuilt))) { ok = false; detail = 'dossier.json differs from a fresh buildDossier'; }
      else if (have.length > 1.5 * 1024 * 1024) { ok = false; detail = `dossier is ${have.length} bytes, over 1.5 MiB`; }
      else {
        const text = JSON.parse(have.toString('utf8')).text;
        const cut = text.includes('[Cut at');
        detail = `byte-identical rebuild, ${have.length} bytes${cut ? '; WARNING: dossier text cut some dashboard source' : '; dashboard source fits whole in the 65,536-byte text cap'}`;
      }
    }
  }
  check('dossier_matches', ok, detail);
}

const failed = results.filter((r) => !r.ok).length;
console.log(failed === 0 ? `\n7/7 gates pass` : `\n${failed} gate(s) fail`);
process.exit(failed === 0 ? 0 : 1);
