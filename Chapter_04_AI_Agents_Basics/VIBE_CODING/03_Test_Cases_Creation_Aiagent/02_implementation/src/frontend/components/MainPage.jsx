import React, { useState } from 'react';
import { api } from '../api.js';
import Markdown from './Markdown.jsx';

export default function MainPage() {
  const [id, setId] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const go = async () => {
    if (busy || !id.trim()) return;           // prevents duplicate submissions
    setBusy(true); setError(''); setResult(null);
    try { setResult(await api('/generate', { issueId: id })); }
    catch (e) { setError(e.message); }         // input is preserved on failure
    setBusy(false);
  };

  const copy = () => navigator.clipboard.writeText(result.cases).catch(() => setError('Copy failed.'));
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([result.cases], { type: 'text/markdown' }));
    a.download = `${result.issue.key}-test-cases.md`; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <section className="page main">
      <div className="reply" aria-live="polite">
        {busy && <div className="state"><span className="spinner" />Retrieving Jira issue and generating test cases…</div>}
        {!busy && error && <div className="state err" role="alert"><strong>Could not generate test cases.</strong><br />{error}</div>}
        {!busy && !error && !result && <div className="state muted">Reply with cases appears here.<br />Enter a Jira issue ID below (e.g. QA-123).</div>}
        {!busy && result && <>
          <p className="source">Source: <a href={result.issue.url} target="_blank" rel="noreferrer">{result.issue.key}</a> — {result.issue.summary}</p>
          <p><button onClick={copy}>Copy</button> <button onClick={download}>Download .md</button></p>
          <Markdown text={result.cases} />
        </>}
      </div>
      <div className="prompt">
        <input value={id} placeholder="Prompt (Jira ticket), e.g. QA-123" aria-label="Jira issue ID" disabled={busy}
          onChange={(e) => setId(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
        <button onClick={go} disabled={busy || !id.trim()}>{busy ? 'Generating…' : 'Generate'}</button>
      </div>
    </section>
  );
}
