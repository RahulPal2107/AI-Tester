// Streaming log reader: handles plain logs, .gz, .tar, .tar.gz/.tgz of any size (e.g. 500 MB)
// in constant memory. Each text log is summarised (error signatures, first/last lines), not loaded whole.
import zlib from 'zlib';
import { Readable, pipeline } from 'stream';
import { openAttachment } from './jira.js';

const MAX_ATTACHMENTS = 5, MAX_TOTAL_SCAN = 6 * 1024 ** 3, SMALL = 5000, BUDGET = 8000, TOP_FILES = 4;
const SKIP_EXT = /\.(png|jpe?g|webp|bmp|gif|mcap|zip|gz|tgz|tar|bin|db|pcd|pdf|mp4|so|o)$/i;
const ERR = /\b(error|errors|fatal|exception|fail(ed|ure|ing)?|timeout|timed out|refused|denied|panic|crash(ed)?|warn(ing)?)\b/i;
const STRONG = /\b(error|errors|fatal|exception|fail(ed|ure|ing)?|timeout|timed out|refused|denied|panic|crash(ed)?)\b/i;

// Remove secrets before anything reaches the LLM, the UI or the Jira comment.
export const redact = (s) => s
  .replace(/(authorization|password|passwd|pwd|secret|token|api[_-]?key)(["']?\s*[:=]\s*["']?)(?:Bearer\s+|Basic\s+)?[^\s"',;]+/gi, '$1$2[REDACTED]')
  .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/g, 'Bearer [REDACTED]');

const cut = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);
const sig = (l) => l.replace(/\d{4}[-/]\d\d[-/]\d\d[T ]\d\d:\d\d:\d\d[.,\d]*Z?/g, '').replace(/0x[0-9a-f]+/gi, '#').replace(/\d+/g, '#').trim().slice(0, 140);

// Line-by-line scanner with bounded memory.
class Scanner {
  constructor(name, size) {
    Object.assign(this, { name, size, lines: 0, strong: 0, warn: 0, binary: false, carry: '', small: '', head: [], tail: [], sigs: new Map() });
  }
  write(buf) {
    if (this.binary) return;
    if (this.lines === 0 && !this.carry && buf.includes(0)) { this.binary = true; return; }
    if (this.small.length <= SMALL) this.small += buf.toString('latin1', 0, Math.min(buf.length, SMALL + 1));
    const parts = (this.carry + buf.toString('latin1')).split('\n');
    this.carry = cut(parts.pop(), 2000);
    for (const l of parts) this.line(l);
  }
  line(l) {
    this.lines++;
    if (this.head.length < 3) this.head.push(cut(l, 250));
    this.tail.push(l); if (this.tail.length > 8) this.tail.shift();
    if (!ERR.test(l)) return;
    const strong = STRONG.test(l);
    strong ? this.strong++ : this.warn++;
    const k = (strong ? 'E:' : 'W:') + sig(l);
    const e = this.sigs.get(k);
    if (e) { e.count++; e.last = cut(l, 220); }
    else if (this.sigs.size < 300) this.sigs.set(k, { count: 1, strong, first: cut(l, 220), last: null });
  }
  end() { if (!this.binary && this.carry) this.line(this.carry); }
  summary() {
    const mb = (this.size / 1048576).toFixed(1);
    if (this.size <= SMALL && this.small.length <= SMALL) return { text: this.small, trimmed: false };
    const top = [...this.sigs.values()].sort((a, b) => b.strong - a.strong || b.count - a.count).slice(0, 5);
    const t = [`[${this.name}: ${mb} MB, ${this.lines} lines, ${this.strong} error-like lines, ${this.warn} warnings]`,
      'FIRST LINES:', ...this.head, 'TOP ERROR/WARN PATTERNS (count: first occurrence → last occurrence):',
      ...top.map((e) => `- ${e.count}x: ${e.first}${e.last ? '  →  ' + e.last : ''}`), 'LAST LINES:', ...this.tail.slice(-5).map((l) => cut(l, 250))];
    return { text: t.join('\n'), trimmed: true };
  }
}

// Streaming tar reader (regular files; GNU long names and pax paths supported).
async function readTar(stream, onEntry, budget) {
  let hdr = Buffer.alloc(0), state = 'header', remaining = 0, pad = 0, h = null, meta = null, nextName = null;
  for await (const chunk of stream) {
    budget.used += chunk.length;
    if (budget.used > MAX_TOTAL_SCAN) { stream.destroy(); budget.truncated = true; return; }
    for (let off = 0; off < chunk.length;) {
      if (state === 'header') {
        const take = chunk.subarray(off, off + 512 - hdr.length); off += take.length; hdr = Buffer.concat([hdr, take]);
        if (hdr.length < 512) continue;
        const str = (s, n) => hdr.toString('utf8', s, s + n).replace(/\0[\s\S]*$/, '');
        if (hdr[0] === 0) { hdr = Buffer.alloc(0); continue; }
        const size = parseInt(str(124, 12).trim() || '0', 8) || 0, type = String.fromCharCode(hdr[156] || 48);
        const pre = str(345, 155), name = nextName || (pre ? pre + '/' : '') + str(0, 100);
        hdr = Buffer.alloc(0); pad = (512 - (size % 512)) % 512; remaining = size; meta = null; h = null;
        if (type === 'L' || type === 'x') meta = { type, bufs: [] };
        else { nextName = null; if (type === '0' || type === '\0') h = onEntry(name, size); }
        state = remaining ? 'body' : pad ? 'pad' : 'header';
        if (!remaining && h) h.end();
      } else if (state === 'body') {
        const n = Math.min(remaining, chunk.length - off), part = chunk.subarray(off, off + n);
        meta ? meta.bufs.push(part) : h?.write(part);
        off += n; remaining -= n;
        if (!remaining) {
          if (meta) { const t = Buffer.concat(meta.bufs).toString('utf8'); nextName = meta.type === 'L' ? t.replace(/\0.*$/s, '') : (t.match(/\bpath=([^\n]*)/) || [])[1] || null; }
          else h?.end();
          state = pad ? 'pad' : 'header';
        }
      } else { const n = Math.min(pad, chunk.length - off); off += n; pad -= n; if (!pad) state = 'header'; }
    }
  }
}

// Peek at the first 512 bytes without losing them.
async function peek(stream) {
  const it = stream[Symbol.asyncIterator]();
  let head = Buffer.alloc(0);
  while (head.length < 512) { const { value, done } = await it.next(); if (done) break; head = Buffer.concat([head, value]); }
  const rest = Readable.from((async function* () { if (head.length) yield head; for (;;) { const { value, done } = await it.next(); if (done) return; yield value; } })());
  return { head, rest };
}

async function scanAttachment(cfg, a, scans, skipped, budget) {
  let { head, rest } = await peek(Readable.fromWeb(await openAttachment(cfg, a)));
  if (head[0] === 0x1f && head[1] === 0x8b) ({ head, rest } = await peek(pipeline(rest, zlib.createGunzip(), () => {})));
  if (head.length > 262 && head.toString('latin1', 257, 262) === 'ustar') {
    let skippedCount = 0;
    await readTar(rest, (name, size) => {
      if (SKIP_EXT.test(name) || (/\.json$/i.test(name) && size > 200 * 1024) || size === 0) { skippedCount++; return null; }
      const s = new Scanner(`${a.name}:${name}`, size); scans.push(s); return s;
    }, budget);
    if (skippedCount) skipped.push(`${a.name}: ${skippedCount} non-log entries skipped (images, archives, binaries, nested .gz, large json)`);
  } else {
    const s = new Scanner(a.name, a.size); scans.push(s);
    for await (const c of rest) { budget.used += c.length; s.write(c); if (budget.used > MAX_TOTAL_SCAN) { budget.truncated = true; break; } }
    s.end();
  }
}

export async function collectLogs(cfg, attachments) {
  const scans = [], skipped = [], budget = { used: 0, truncated: false };
  for (const a of attachments.slice(0, MAX_ATTACHMENTS)) {
    if (SKIP_EXT.test(a.name) && !/\.(gz|tgz|tar)$/i.test(a.name)) { skipped.push(`${a.name}: not a supported log type`); continue; }
    try { await scanAttachment(cfg, a, scans, skipped, budget); }
    catch (e) { skipped.push(`${a.name}: ${e.message || 'could not be read'}`); }
  }
  if (attachments.length > MAX_ATTACHMENTS) skipped.push(`${attachments.length - MAX_ATTACHMENTS} attachments beyond the limit of ${MAX_ATTACHMENTS}`);
  if (budget.truncated) skipped.push('scan stopped at the size limit; analysis covers only part of the data');
  const ok = scans.filter((s) => !s.binary && (s.lines > 0 || s.small));
  ok.sort((x, y) => y.strong - x.strong || y.warn - x.warn || x.name.localeCompare(y.name));
  const files = []; let used = 0;
  for (const s of ok.slice(0, TOP_FILES)) {
    const { text, trimmed } = s.summary(); const t = redact(text);
    if (used + t.length > BUDGET && files.length) break;
    used += t.length; files.push({ name: s.name, text: t, trimmed });
  }
  if (ok.length > files.length)
    files.push({ name: 'ARCHIVE INVENTORY (other log files, not detailed)', trimmed: true,
      text: redact(ok.slice(files.length).slice(0, 15).map((s) => `${s.name} — ${(s.size / 1048576).toFixed(1)} MB, ${s.strong} error-like, ${s.warn} warn`).join('\n')) });
  return { files, skipped };
}
