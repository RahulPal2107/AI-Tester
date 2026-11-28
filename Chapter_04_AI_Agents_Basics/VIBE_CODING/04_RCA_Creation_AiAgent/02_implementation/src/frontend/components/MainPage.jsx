import React, { useState } from 'react';
import { api } from '../api.js';
import Markdown from './Markdown.jsx';

export default function MainPage() {
  const [id, setId] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [posted, setPosted] = useState('');
  const [confirming, setConfirming] = useState(false);

  const go = async () => {
    if (busy || !id.trim()) return;           // prevents duplicate submissions
    setBusy(true); setError(''); setResult(null); setPosted(''); setConfirming(false);
    try { setResult(await api('/generate', { issueId: id })); }
    catch (e) { setError(e.message); }         // input is preserved on failure
    setBusy(false);
  };

  const post = async () => {
    if (busy || posted) return;
    setBusy(true); setError('');
    try { setPosted((await api('/reply', { issueId: result.issue.key, rca: result.rca, confirmed: true })).url); setConfirming(false); }
    catch (e) { setError(e.message); }         // RCA is kept on failure
    setBusy(false);
  };

  const copy = () => navigator.clipboard.writeText(result.rca).catch(() => setError('Copy failed.'));
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([result.rca], { type: 'text/markdown' }));
    a.download = `${result.issue.key}-RCA.md`; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <section className="page main">
      <div className="reply" aria-live="polite">
        {busy && !result && <div className="state"><span className="spinner" />Retrieving ticket and logs, generating RCA… (large archives can take a few minutes)</div>}
        {!busy && !result && error && <div className="state err" role="alert"><strong>Could not generate RCA.</strong><br />{error}</div>}
        {!busy && !error && !result && <div className="state muted">Reply with RCA appears here.<br />Enter a Jira ticket ID below (e.g. SUP-456).</div>}
        {result && <>
          <p className="source">Source: <a href={result.issue.url} target="_blank" rel="noreferrer">{result.issue.key}</a> — {result.issue.summary}<br />
            Logs analysed: {result.logs.join(', ') || 'none'}{result.skipped.length ? ` · Skipped: ${result.skipped.join('; ')}` : ''}</p>
          <p><button onClick={copy}>Copy</button> <button onClick={download}>Download .md</button>{' '}
            {!posted && !confirming && <button onClick={() => setConfirming(true)} disabled={busy}>Reply with RCA and Update the ticket</button>}
            {confirming && !posted && <>Post this RCA as a comment on {result.issue.key}? <button onClick={post} disabled={busy}>{busy ? 'Posting…' : 'Confirm & post'}</button> <button onClick={() => setConfirming(false)} disabled={busy}>Cancel</button></>}
            {posted && <span>Posted ✔ <a href={posted} target="_blank" rel="noreferrer">view comment</a></span>}</p>
          {error && <p className="err" role="alert">{error}</p>}
          <Markdown text={result.rca} />
        </>}
      </div>
      <div className="prompt">
        <input value={id} placeholder="Prompt (JIRA ticket), e.g. SUP-456" aria-label="Jira ticket ID" disabled={busy}
          onChange={(e) => setId(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
        <button onClick={go} disabled={busy || !id.trim()}>{busy && !result ? 'Generating…' : 'Generate RCA'}</button>
      </div>
    </section>
  );
}
