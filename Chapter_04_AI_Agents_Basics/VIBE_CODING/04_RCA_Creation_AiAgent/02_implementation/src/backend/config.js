import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.join(here, '..', '..');                      // 02_Implementation
// Nearest .env in a parent folder (searches upward from this project).
export const envPath = (() => {
  for (let d = path.join(root, '..'); ; d = path.dirname(d)) {
    if (fs.existsSync(path.join(d, '.env'))) return path.join(d, '.env');
    if (path.dirname(d) === d) return path.join(root, '..', '..', '.env');
  }
})();
export const templatePath = path.join(root, 'src', 'backend', 'template.md');
dotenv.config({ path: envPath });

const e = process.env;
// In-memory settings. Seeded from .env; never written back to disk.
export const cfg = {
  jiraUrl: e.JIRA_BASE_URL || '',
  jiraEmail: e.JIRA_EMAIL || '',
  jiraToken: e.JIRA_API_TOKEN || '',
  provider: 'groq',
  groqKey: e.GROQ_API_KEY || '',
  groqModel: 'openai/gpt-oss-120b',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'llama3',
};
export const SECRETS = ['jiraToken', 'groqKey'];

export const publicSettings = () =>
  Object.fromEntries(Object.entries(cfg).map(([k, v]) => [k, SECRETS.includes(k) && v ? '(saved)' : v]));

// Per-request settings: env defaults overridden by what the user entered in the browser.
// Nothing is stored on the server, so users never share credentials.
export const makeCfg = (body = {}) => {
  const c = { ...cfg };
  for (const [k, v] of Object.entries(body || {}))
    if (k in c && typeof v === 'string' && v !== '(saved)' && v.trim()) c[k] = v.trim();
  return c;
};
