// Read-only Jira access: only GET requests are ever issued.
import { cfg } from './config.js';
import { AppError, call } from './http.js';

const baseUrl = () => cfg.jiraUrl.replace(/\/+$/, '');

function get(p) {
  if (!cfg.jiraUrl || !cfg.jiraEmail || !cfg.jiraToken)
    throw new AppError('Jira is not configured. Open Settings and provide URL, email and API token.', 400);
  const auth = Buffer.from(`${cfg.jiraEmail}:${cfg.jiraToken}`).toString('base64');
  return call(baseUrl() + p, { method: 'GET', headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' } }, 'Jira');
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

export const testConnection = async () => (await get('/rest/api/3/myself')).displayName;

export const KEY_RE = /^[A-Z][A-Z0-9_]+-\d+$/;

export async function fetchIssue(key) {
  const i = await get(`/rest/api/3/issue/${encodeURIComponent(key)}?expand=names`);
  const f = i.fields || {};
  const names = i.names || {};
  // Any custom field whose name looks like acceptance criteria is surfaced as-is.
  const ac = Object.entries(f)
    .filter(([k, v]) => v && /acceptance/i.test(names[k] || ''))
    .map(([k, v]) => `${names[k]}:\n${adf(v)}`);
  const comments = (f.comment?.comments || []).map((c) => `[${c.author?.displayName || 'unknown'}] ${adf(c.body).trim()}`);
  const links = (f.issuelinks || []).map((l) => {
    const o = l.outwardIssue || l.inwardIssue;
    return o ? `${l.type?.name}: ${o.key} - ${o.fields?.summary || ''}` : null;
  }).filter(Boolean);
  return {
    key: i.key,
    url: `${baseUrl()}/browse/${i.key}`,
    summary: f.summary || '',
    type: f.issuetype?.name, status: f.status?.name, priority: f.priority?.name,
    labels: f.labels || [], components: (f.components || []).map((c) => c.name),
    description: adf(f.description).trim(),
    acceptance: ac, comments, links,
  };
}

export const ticketText = (t) => [
  `Key: ${t.key}`, `URL: ${t.url}`, `Title: ${t.summary}`,
  `Type: ${t.type || 'n/a'}`, `Status: ${t.status || 'n/a'}`, `Priority: ${t.priority || 'n/a'}`,
  `Labels: ${t.labels.join(', ') || 'none'}`, `Components: ${t.components.join(', ') || 'none'}`,
  `\nDescription:\n${t.description || '(empty)'}`,
  `\nAcceptance criteria fields:\n${t.acceptance.join('\n') || '(none found)'}`,
  `\nLinked issues:\n${t.links.join('\n') || '(none)'}`,
  `\nComments:\n${t.comments.join('\n') || '(none)'}`,
].join('\n');
