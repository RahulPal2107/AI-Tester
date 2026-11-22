export const api = (path, body) =>
  fetch('/api' + path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .then(async (r) => {
      let j = {};
      try { j = await r.json(); } catch { /* non-JSON */ }
      if (!r.ok) throw new Error(j.error || `Request failed (${r.status}).`);
      return j;
    }, () => { throw new Error('Cannot reach the backend. Is the server running?'); });
