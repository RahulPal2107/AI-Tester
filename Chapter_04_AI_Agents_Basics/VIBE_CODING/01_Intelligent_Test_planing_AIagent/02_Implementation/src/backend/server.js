import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { cfg, publicSettings, updateSettings } from './config.js';
import { AppError } from './http.js';
import { KEY_RE, testConnection } from './jira.js';
import { testLlm } from './llm.js';
import { generatePlan } from './plan.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '100kb' }));

const wrap = (fn) => async (req, res) => {
  try { res.json(await fn(req)); }
  catch (e) {
    const status = e instanceof AppError ? e.status : 500;
    res.status(status).json({ error: e instanceof AppError ? e.message : 'Unexpected server error.' });
  }
};

// Secrets are never returned; they are shown as "(saved)".
app.get('/api/settings', (_q, res) => res.json(publicSettings()));
app.post('/api/settings', (req, res) => { updateSettings(req.body); res.json({ ok: true }); });

app.post('/api/test', wrap(async (req) => {
  updateSettings(req.body?.settings);
  const what = req.body?.what;
  if (what === 'jira') return { result: `Jira connection OK (authenticated as ${await testConnection()}).` };
  if (what === 'groq' || what === 'ollama') {
    await testLlm(what);
    return { result: `${what === 'groq' ? 'Groq' : 'Ollama'} connection OK.` };
  }
  throw new AppError('Unknown test target.', 400);
}));

app.post('/api/generate', wrap(async (req) => {
  const key = String(req.body?.issueId ?? '').trim().toUpperCase();
  if (!key) throw new AppError('Enter a Jira issue ID, e.g. QA-123.', 400);
  if (!KEY_RE.test(key)) throw new AppError('Invalid issue ID. Expected format like QA-123.', 400);
  return generatePlan(key);
}));

app.use(express.static(path.join(here, '..', 'frontend', 'dist')));
const port = process.env.PORT || 3001;
if (!process.env.VERCEL) app.listen(port, '127.0.0.1', () => console.log(`Listening on http://localhost:${port}`));
export default app;
