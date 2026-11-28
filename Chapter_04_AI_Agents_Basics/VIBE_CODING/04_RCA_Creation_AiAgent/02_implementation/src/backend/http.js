export class AppError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}

// fetch wrapper that maps failures to safe, readable messages (never includes headers/secrets).
export async function call(url, opts, what) {
  let r;
  try { r = await fetch(url, { ...opts, signal: AbortSignal.timeout(120000) }); }
  catch { throw new AppError(`${what}: network failure or service unreachable.`); }
  if (r.status === 401) throw new AppError(`${what}: authentication failed (401). Check credentials in Settings.`, 401);
  if (r.status === 403) throw new AppError(`${what}: permission denied (403).`, 403);
  if (r.status === 404) throw new AppError(`${what}: not found (404).`, 404);
  if (r.status === 413) throw new AppError(`${what}: request too large for the model's limit (413). Reduce log size or switch model in Settings.`, 413);
  if (r.status === 429) throw new AppError(`${what}: rate limited (429). Try again shortly.`, 429);
  if (!r.ok) throw new AppError(`${what}: HTTP ${r.status}.`);
  try { return await r.json(); } catch { throw new AppError(`${what}: invalid response.`); }
}
