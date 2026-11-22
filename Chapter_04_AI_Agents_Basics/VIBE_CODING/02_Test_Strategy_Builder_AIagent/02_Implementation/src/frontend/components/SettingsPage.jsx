import React, { useEffect, useState } from 'react';
import { api } from '../api.js';

function Field({ label, name, s, set, type = 'text' }) {
  return <label>{label}<input type={type} autoComplete="off" value={s[name] ?? ''} onChange={(e) => set({ ...s, [name]: e.target.value })} /></label>;
}

export default function SettingsPage() {
  const [s, set] = useState(null);
  const [msgs, setMsgs] = useState({});
  const [busy, setBusy] = useState('');

  useEffect(() => { api('/settings').then(set).catch((e) => setMsgs({ load: { err: true, text: e.message } })); }, []);

  const test = async (what, group) => {
    if (busy) return;
    setBusy(what); setMsgs((m) => ({ ...m, [group]: { text: 'Testing…' } }));
    try { const r = await api('/test', { what, settings: s }); setMsgs((m) => ({ ...m, [group]: { text: r.result } })); }
    catch (e) { setMsgs((m) => ({ ...m, [group]: { err: true, text: e.message } })); }
    setBusy('');
  };
  const save = async (group) => {
    try { await api('/settings', s); setMsgs((m) => ({ ...m, [group]: { text: 'Saved for this session (not written to disk).' } })); }
    catch (e) { setMsgs((m) => ({ ...m, [group]: { err: true, text: e.message } })); }
  };
  const Msg = ({ g }) => msgs[g] ? <p className={'msg' + (msgs[g].err ? ' err' : '')} role="status">{msgs[g].text}</p> : null;

  if (!s) return <section className="page settings"><div className="state muted">{msgs.load?.text || 'Loading settings…'}</div></section>;

  return (
    <section className="page settings">
      <div className="card">
        <h2>Jira</h2>
        <p className="hint">Connections, token, email, URL, test connection</p>
        <Field label="Jira URL" name="jiraUrl" s={s} set={set} />
        <Field label="Email" name="jiraEmail" s={s} set={set} />
        <Field label="API token" name="jiraToken" s={s} set={set} type="password" />
        <div className="actions">
          <button onClick={() => save('jira')}>Save</button>
          <button onClick={() => test('jira', 'jira')} disabled={!!busy}>Test connection</button>
        </div>
        <Msg g="jira" />
      </div>

      <div className="card">
        <h2>LLM configuration</h2>
        <label>Active provider
          <select value={s.provider} onChange={(e) => set({ ...s, provider: e.target.value })}>
            <option value="ollama">Ollama (local)</option>
            <option value="groq">groq.com</option>
          </select>
        </label>
        <h3>1. Ollama connection</h3>
        <Field label="Ollama URL" name="ollamaUrl" s={s} set={set} />
        <Field label="Ollama model" name="ollamaModel" s={s} set={set} />
        <h3>2. groq.com (API key)</h3>
        <Field label="Groq API key" name="groqKey" s={s} set={set} type="password" />
        <Field label="Groq model" name="groqModel" s={s} set={set} />
        <div className="actions">
          <button onClick={() => save('llm')}>Save</button>
          <button onClick={() => test('ollama', 'llm')} disabled={!!busy}>Test local LLM</button>
          <button onClick={() => test('groq', 'llm')} disabled={!!busy}>Test groq.com</button>
        </div>
        <Msg g="llm" />
        <p className="hint">Saved secrets show as “(saved)”; leave unchanged to keep them. Secrets stay on the server.</p>
      </div>
    </section>
  );
}
