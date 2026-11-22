import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const root = path.join(here, '..', '..');                      // 02_Implementation
export const envPath = path.join(root, '..', '..', '.env');           // VIBE_CODING/.env (parent folder)
export const templatePath = path.join(root, '..', '01_plan', 'testcase_template.md');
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

export const updateSettings = (body = {}) => {
  for (const [k, v] of Object.entries(body))
    if (k in cfg && typeof v === 'string' && v !== '(saved)') cfg[k] = v.trim();
};
