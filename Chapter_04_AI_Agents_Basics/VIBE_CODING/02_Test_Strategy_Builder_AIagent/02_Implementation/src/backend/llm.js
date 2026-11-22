import { cfg } from './config.js';
import { AppError, call } from './http.js';

export async function chat(system, user) {
  const messages = [{ role: 'system', content: system }, { role: 'user', content: user }];
  let out;
  if (cfg.provider === 'groq') {
    if (!cfg.groqKey) throw new AppError('Groq API key is not configured. Open Settings.', 400);
    const j = await call('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.groqKey}` },
      body: JSON.stringify({ model: cfg.groqModel, temperature: 0, seed: 1, messages }),
    }, 'Groq');
    out = j.choices?.[0]?.message?.content;
  } else if (cfg.provider === 'ollama') {
    if (!cfg.ollamaUrl) throw new AppError('Ollama URL is not configured. Open Settings.', 400);
    const j = await call(cfg.ollamaUrl.replace(/\/+$/, '') + '/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: cfg.ollamaModel, stream: false, options: { temperature: 0, seed: 1 }, messages }),
    }, 'Ollama');
    out = j.message?.content;
  } else throw new AppError('Unknown LLM provider.', 400);
  if (!out || !out.trim()) throw new AppError('Test strategy generation failed: the model returned an empty response.');
  return out.trim();
}

export const testLlm = async (provider) => {
  if (provider) cfg.provider = provider;
  await chat('Reply with one word.', 'Say OK');
  return cfg.provider;
};
