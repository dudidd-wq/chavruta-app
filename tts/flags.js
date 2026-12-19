// Remote flags (plan §4.4): site/flags.json, fetched on every navigation with cache:'no-store' and a 1.5 s timeout,
// never blocking first paint or the existing player (the saved copy is used until the answer arrives).
//   pro: hidden|beta|default|off – hidden = the code is present and inert, opened only by ?pro-unlock=<code> (a soft gate
//   against accidental exposure, not access control: only the SHA-256 of the code is in the repo);
//   cloud / prepared: on|off; coi: on|off (remote kill switch for cross-origin isolation – the service worker reads it).
// ?safe=1 turns everything new off for this tab; ?safe=1 and ?no-coi=1 also remove this device's COI marker.
// Storage may be blocked (a getter that throws): every access is inside a try, never in a default parameter.
export const DEFAULT_FLAGS = { pro: 'hidden', cloud: 'on', prepared: 'off', coi: 'on' };
export const UNLOCK_HASH = '357a2a77ba1bd7f44a10e56e1db6886b6add333f6eefca2e4e32510bea2a3c0c';
const KEY = 'flags-v1', UNLOCK = 'pro-unlocked';
const ls = () => { try { return globalThis.localStorage; } catch { return null; } };
const ss = () => { try { return globalThis.sessionStorage; } catch { return null; } };
export function savedFlags(store) { try { store ??= ls(); return { ...DEFAULT_FLAGS, ...JSON.parse(store.getItem(KEY) || '{}') }; } catch { return { ...DEFAULT_FLAGS }; } }
export function sanitizeFlags(f) {
  const o = { ...DEFAULT_FLAGS };
  if (['hidden', 'beta', 'default', 'off'].includes(f?.pro)) o.pro = f.pro;
  for (const k of ['cloud', 'prepared', 'coi']) if (['on', 'off'].includes(f?.[k])) o[k] = f[k];
  return o;
}
export async function refreshFlags({ fetchFn = globalThis.fetch, store, timeout = 1500, url = 'flags.json' } = {}) {
  const ctl = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(() => ctl?.abort(), timeout);
  try { const r = await fetchFn(url, { cache: 'no-store', signal: ctl?.signal }); if (!r.ok) return savedFlags(store); const f = sanitizeFlags(await r.json()); try { (store ?? ls()).setItem(KEY, JSON.stringify(f)); } catch { /* blocked */ } return f; }
  catch { return savedFlags(store); } finally { clearTimeout(t); }
}
async function sha256hex(s) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
/** ?pro-unlock=<code> on this URL: remembered on the device when the code's hash matches. Returns true if unlocked now. */
/** The code is removed from the address bar and history at once (never left in a link the reader may share). */
export async function handleUnlock(href = globalThis.location?.href, store, hist = globalThis.history) {
  let u; try { u = new URL(href); } catch { return false; }
  const code = u.searchParams.get('pro-unlock'); if (!code) return false;
  u.searchParams.delete('pro-unlock'); try { hist?.replaceState?.(hist.state, '', u.pathname + u.search + u.hash); } catch { /* not a window */ }
  const ok = (await sha256hex(code)) === UNLOCK_HASH; if (ok) try { (store ?? ls()).setItem(UNLOCK, '1'); } catch { /* blocked */ }
  return ok;
}
export const safeMode = (href = globalThis.location?.href, st) => { try { st ??= ss(); if (new URL(href).searchParams.get('safe') === '1') st.setItem('safe', '1'); return st.getItem('safe') === '1'; } catch { return false; } };
/** Is the pro voice UI available on this device? */
export function proVisible(flags, store, safe) {
  try {
    flags ??= savedFlags(); safe ??= safeMode();
    if (safe || flags.pro === 'off') return false;
    if (flags.pro === 'beta' || flags.pro === 'default') return true;
    return (store ?? ls()).getItem(UNLOCK) === '1';
  } catch { return false; }
}
export const lockPro = store => { try { (store ?? ls()).removeItem(UNLOCK); } catch { /* blocked */ } };
/** Chromium (incl. Edge, Samsung Internet, Android WebView): the only engine the COI marker is written for (§8.2) */
export const isChromium = (nav = globalThis.navigator || {}) => !!nav.userAgentData?.brands?.some?.(b => /Chromium/.test(b.brand)) || (/Chrome\//.test(nav.userAgent || '') && !/Firefox|FxiOS|CriOS/.test(nav.userAgent || ''));
async function postCoi() { try { (await navigator.serviceWorker?.ready)?.active?.postMessage({ type: 'coi-device' }); navigator.serviceWorker?.controller?.postMessage({ type: 'coi-device' }); } catch { /* no service worker */ } }
export async function clearCoiMarker() {
  try { if (typeof caches === 'object' && await caches.has('pro-state')) { await (await caches.open('pro-state')).delete('coi-device'); await postCoi(); return true; } } catch { /* storage blocked */ }
  return false;
}
/** At start-up (§8.2): ?safe=1 / ?no-coi=1 remove the marker; a marked device whose page is controlled by the service
 *  worker but not isolated (a browser that ignores the headers, or a failed opt-in) loses the marker – unless the remote
 *  coi: off switch explains it (then the marker stays for when the switch is turned back on). Returns what it did. */
export async function coiStartup({ href = globalThis.location?.href, flags, isolated = globalThis.crossOriginIsolated === true, controlled = !!globalThis.navigator?.serviceWorker?.controller } = {}) {
  try {
    const u = new URL(href);
    if (u.searchParams.get('no-coi') === '1' || u.searchParams.get('safe') === '1') return (await clearCoiMarker()) ? 'cleared' : 'none';
    if (typeof caches !== 'object' || !(await caches.has('pro-state'))) return 'none';
    const marked = !!(await (await caches.open('pro-state')).match('coi-device'));
    if (marked && controlled && !isolated && (flags ?? savedFlags()).coi !== 'off') { await clearCoiMarker(); return 'not-isolated'; }
    return marked ? 'marked' : 'none';
  } catch { return 'error'; }
}

// the pro voice's own settings live beside the flags, not in the app's prefs (exported settings / backups unchanged)
const PV = 'pro-voice', PREV = 'pro-prev-engine', PH_PRE = 'pro-ph-prepass', VOICES = ['daniel', 'jonathan', 'yael', 'noa'];
export const proVoicePref = store => { try { const v = (store ?? ls()).getItem(PV); return VOICES.includes(v) ? v : 'daniel'; } catch { return 'daniel'; } };
export const setProVoicePref = (v, store) => { try { if (VOICES.includes(v)) (store ?? ls()).setItem(PV, v); } catch { /* blocked */ } };
export const rememberEngine = (e, store) => { try { if (['web', 'piper'].includes(e)) (store ?? ls()).setItem(PREV, e); } catch { /* blocked */ } };
export const previousEngine = store => { try { const e = (store ?? ls()).getItem(PREV); return ['web', 'piper'].includes(e) ? e : 'web'; } catch { return 'web'; } };
export const proPhonikudPrepass = store => { try { return (store ?? ls()).getItem(PH_PRE) === '1'; } catch { return false; } };
export const setProPhonikudPrepass = (on, store) => { try { const s = store ?? ls(); on ? s.setItem(PH_PRE, '1') : s.removeItem(PH_PRE); } catch { /* blocked */ } };
