import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { makeCfg, publicSettings } from './config.js';
import { AppError } from './http.js';
import { KEY_RE, testConnection, addComment } from './jira.js';
import { testLlm } from './llm.js';
import { generateRca } from './rca.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json({ limit: '300kb' }));

const wrap = (fn) => async (req, res) => {
  try { res.json(await fn(req)); }
  catch (e) {
    const status = e instanceof AppError ? e.status : 500;
    res.status(status).json({ error: e instanceof AppError ? e.message : 'Unexpected server error.' });
  }
};

// Secrets are never returned; they are shown as "(saved)".
app.get('/api/settings', (_q, res) => res.json(publicSettings()));

app.post('/api/test', wrap(async (req) => {
  const cfg = makeCfg(req.body?.settings);
  const what = req.body?.what;
  if (what === 'jira') return { result: `Jira connection OK (authenticated as ${await testConnection(cfg)}).` };
  if (what === 'groq' || what === 'ollama') {
    await testLlm(cfg, what);
    return { result: `${what === 'groq' ? 'Groq' : 'Ollama'} connection OK.` };
  }
  throw new AppError('Unknown test target.', 400);
}));

const keyOf = (req) => {
  const key = String(req.body?.issueId ?? '').trim().toUpperCase();
  if (!key) throw new AppError('Enter a Jira ticket ID, e.g. SUP-456.', 400);
  if (!KEY_RE.test(key)) throw new AppError('Invalid ticket ID. Expected format like SUP-456.', 400);
  return key;
};

app.post('/api/generate', wrap((req) => generateRca(makeCfg(req.body?.settings), keyOf(req))));

// Only write to Jira: add the RCA as a comment, when the user confirmed in the UI.
app.post('/api/reply', wrap(async (req) => {
  const rca = String(req.body?.rca ?? '').trim();
  if (!rca) throw new AppError('No RCA to post. Generate one first.', 400);
  if (req.body?.confirmed !== true) throw new AppError('Posting requires confirmation.', 400);
  return { url: await addComment(makeCfg(req.body?.settings), keyOf(req), rca) };
}));

app.use(express.static(path.join(here, '..', 'frontend', 'dist')));
const port = process.env.PORT || 3001;
if (!process.env.VERCEL) app.listen(port, '127.0.0.1', () => console.log(`Listening on http://localhost:${port}`));
export default app;
