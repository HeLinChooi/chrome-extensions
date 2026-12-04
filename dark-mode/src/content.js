import { sendMessage } from './native.js';
import { enable, disable, setFetchMethod } from 'darkreader';
import { withDefaults, frameSite, modeFor, themeOf } from './lib/settings.js';
import { LIGHT_CSS } from './lib/light.js';

const site = frameSite(location);
const isTopFrame = window === window.top;

/**
 * A content script cannot read a stylesheet from another origin, because of
 * CORS. Dark Reader needs those stylesheets to recolour them, so the
 * background fetches them instead.
 */
setFetchMethod(async (url) => {
  const reply = await sendMessage({ type: 'fetch', url });
  if (!reply || reply.error) throw new Error(`dark-mode could not fetch ${url}: ${reply?.error ?? 'no reply'}`);
  const bytes = Uint8Array.from(atob(reply.base64), (c) => c.charCodeAt(0));
  return new Response(bytes, { headers: { 'content-type': reply.contentType } });
});

const lightStyle = document.createElement('style');
lightStyle.id = 'dark-mode-extension-light';
lightStyle.textContent = LIGHT_CSS;

/**
 * Light mode inverts the whole top page once. An iframe is part of that page,
 * so it is inverted with it, and must not invert itself a second time.
 */
function setLight(on) {
  if (on && isTopFrame) document.documentElement.append(lightStyle);
  else lightStyle.remove();
}

function apply(settings) {
  const mode = modeFor(settings, site);
  setLight(mode === 'light');
  if (mode === 'dark') enable(themeOf(settings));
  else disable();
}

chrome.storage.local.get('settings').then(({ settings }) => apply(withDefaults(settings)));

chrome.storage.onChanged.addListener((changes) => {
  if (changes.settings) apply(withDefaults(changes.settings.newValue));
});
