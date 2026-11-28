// Jira access: GET for reads; the only write is addComment (RCA reply, user-confirmed).
import { AppError, call } from './http.js';

const baseUrl = (cfg) => cfg.jiraUrl.replace(/\/+$/, '');

const authHeader = (cfg) => {
  if (!cfg.jiraUrl || !cfg.jiraEmail || !cfg.jiraToken)
    throw new AppError('Jira is not configured. Open Settings and provide URL, email and API token.', 400);
  return 'Basic ' + Buffer.from(`${cfg.jiraEmail}:${cfg.jiraToken}`).toString('base64');
};

function get(cfg, p) {
  if (!cfg.jiraUrl || !cfg.jiraEmail || !cfg.jiraToken)
    throw new AppError('Jira is not configured. Open Settings and provide URL, email and API token.', 400);
  const auth = Buffer.from(`${cfg.jiraEmail}:${cfg.jiraToken}`).toString('base64');
  return call(baseUrl(cfg) + p, { method: 'GET', headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' } }, 'Jira');
}

// Atlassian Document Format -> plain text
export const adf = (n) => {
  if (!n) return '';
  if (typeof n === 'string') return n;
  const kids = (n.content || []).map(adf).join(n.type === 'bulletList' || n.type === 'orderedList' ? '' : '');
  const text = n.type === 'hardBreak' ? '\n' : (n.text || '');
  const prefix = n.type === 'listItem' ? '- ' : '';
  const suffix = ['paragraph', 'heading', 'listItem', 'codeBlock', 'tableRow'].includes(n.type) ? '\n' : n.type === 'tableCell' || n.type === 'tableHeader' ? ' | ' : '';
  return prefix + text + kids + suffix;
};

export const testConnection = async (cfg) => (await get(cfg, '/rest/api/3/myself')).displayName;

export const KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

export async function fetchIssue(cfg, key) {
  const i = await get(cfg, `/rest/api/3/issue/${encodeURIComponent(key)}?expand=names`);
  const f = i.fields || {};
  const names = i.names || {};
  // Any custom field whose name looks like acceptance criteria is surfaced as-is.
  const ac = Object.entries(f)
    .filter(([k, v]) => v && /acceptance/i.test(names[k] || ''))
    .map(([k, v]) => `${names[k]}:\n${adf(v)}`);
  const comments = (f.comment?.comments || []).map((c) => `[${c.author?.displayName || 'unknown'}] ${adf(c.body).trim()}`);
  const attachments = (f.attachment || []).map((a) => ({ id: a.id, name: a.filename, size: a.size, url: a.content }));
  const links = (f.issuelinks || []).map((l) => {
    const o = l.outwardIssue || l.inwardIssue;
    return o ? `${l.type?.name}: ${o.key} - ${o.fields?.summary || ''}` : null;
  }).filter(Boolean);
  return {
    key: i.key,
    url: `${baseUrl(cfg)}/browse/${i.key}`,
    summary: f.summary || '',
    project: f.project?.name, type: f.issuetype?.name, status: f.status?.name, priority: f.priority?.name,
    labels: f.labels || [], components: (f.components || []).map((c) => c.name),
    description: adf(f.description).trim(),
    acceptance: ac, comments, links, attachments,
  };
}

export const ticketText = (t) => [
  `Key: ${t.key}`, `URL: ${t.url}`, `Title: ${t.summary}`,
  `Project: ${t.project || 'n/a'}`, `Type: ${t.type || 'n/a'}`, `Status: ${t.status || 'n/a'}`, `Priority: ${t.priority || 'n/a'}`,
  `Labels: ${t.labels.join(', ') || 'none'}`, `Components: ${t.components.join(', ') || 'none'}`,
  `\nDescription:\n${t.description || '(empty)'}`,
  `\nAttachments: ${t.attachments.map((a) => a.name).join(', ') || 'none'}`,
  `\nLinked issues:\n${t.links.join('\n') || '(none)'}`,
  `\nComments:\n${t.comments.join('\n') || '(none)'}`,
].join('\n');

// Opens an attachment as a stream (via the configured Jira host only). Caller must drain/destroy it.
export async function openAttachment(cfg, a) {
  const u = new URL(a.url);
  if (u.origin !== new URL(baseUrl(cfg)).origin) throw new AppError('Attachment host mismatch; skipped.', 400);
  let r;
  try { r = await fetch(a.url, { headers: { Authorization: authHeader(cfg) }, signal: AbortSignal.timeout(30 * 60 * 1000) }); }
  catch { throw new AppError('Attachment download failed (network).'); }
  if (!r.ok || !r.body) throw new AppError(`Attachment download failed (HTTP ${r.status}).`);
  return r.body;
}

// Markdown -> minimal Atlassian Document Format (headings + paragraphs).
const toAdf = (md) => ({
  type: 'doc', version: 1,
  content: md.split('\n').filter((l) => l.trim()).map((l) => {
    const h = l.match(/^(#{1,6})\s+(.*)/);
    const text = (h ? h[2] : l).replace(/\*\*/g, '').slice(0, 4000) || ' ';
    return h ? { type: 'heading', attrs: { level: Math.min(h[1].length + 1, 6) }, content: [{ type: 'text', text }] }
      : { type: 'paragraph', content: [{ type: 'text', text }] };
  }),
});

export async function addComment(cfg, key, markdown) {
  const r = await call(`${baseUrl(cfg)}/rest/api/3/issue/${encodeURIComponent(key)}/comment`, {
    method: 'POST',
    headers: { Authorization: authHeader(cfg), Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ body: toAdf(markdown) }),
  }, 'Jira comment');
  return `${baseUrl(cfg)}/browse/${key}?focusedCommentId=${r.id}`;
}
