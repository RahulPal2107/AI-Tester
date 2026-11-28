const KEY = 'tcgen.settings';
export const loadSaved = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
export const saveSettings = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked */ } };

// Settings live in this browser only and are sent with each request; the server stores nothing.
export const api = (path, body) =>
  fetch('/api' + path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ settings: loadSaved(), ...body }) })
    .then(async (r) => {
      let j = {};
      try { j = await r.json(); } catch { /* non-JSON */ }
      if (!r.ok) throw new Error(j.error || `Request failed (${r.status}).`);
      return j;
    }, () => { throw new Error('Cannot reach the backend. Is the server running?'); });
