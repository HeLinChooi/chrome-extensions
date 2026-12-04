/** Settings and site rules. No Chrome calls, so it can be tested in Node. */

export const LIMITS = {
  brightness: [50, 150],
  contrast: [50, 150],
  sepia: [0, 100],
  grayscale: [0, 100],
};

export const DEFAULT_SETTINGS = {
  // Whether a site is dark when it has no choice of its own.
  enabled: true,
  theme: { brightness: 100, contrast: 100, sepia: 0, grayscale: 0 },
  // Site → true (dark) or false (light). Only sites that differ from `enabled` at the time they were switched.
  sites: {},
};

export function withDefaults(stored = {}) {
  const { disabledSites = [], ...rest } = stored;
  return {
    ...DEFAULT_SETTINGS,
    ...rest,
    theme: { ...DEFAULT_SETTINGS.theme, ...stored.theme },
    // disabledSites is the setting from version 0.1.0, which could only turn sites off.
    sites: { ...Object.fromEntries(disabledSites.map((site) => [site, false])), ...stored.sites },
  };
}

/** The host name without "www.", or null for a page that is not http or https. */
export function siteOf(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  return parsed.hostname.replace(/^www\./, '');
}

/**
 * The site a frame belongs to. An iframe follows the top page, so turning a
 * site off also turns off the iframes inside it.
 */
export function frameSite(location) {
  const ancestors = location.ancestorOrigins ?? [];
  return siteOf(ancestors.length ? ancestors[ancestors.length - 1] : location.href);
}

// How each mode is stored in `sites`. true and false are the values from before light mode existed.
const STORED = { dark: true, original: false, light: 'light' };

/**
 * What a site looks like: 'dark' (Dark Reader), 'light' (a dark site turned
 * light) or 'original' (the page as the site made it).
 */
export function modeFor(settings, site) {
  if (site === null) return 'original';
  const stored = settings.sites[site] ?? settings.enabled;
  if (stored === 'light') return 'light';
  return stored ? 'dark' : 'original';
}

export function isDarkFor(settings, site) {
  return modeFor(settings, site) === 'dark';
}

/** Sets one site's mode. A site set to the same mode as the default loses its own choice. */
export function setSiteMode(settings, site, mode) {
  const { [site]: _old, ...sites } = settings.sites;
  const defaultMode = settings.enabled ? 'dark' : 'original';
  return { ...settings, sites: mode === defaultMode ? sites : { ...sites, [site]: STORED[mode] } };
}

/** Switches one site between dark and not dark. A light site becomes dark. */
export function toggleSite(settings, site) {
  return setSiteMode(settings, site, isDarkFor(settings, site) ? 'original' : 'dark');
}

/** Switches one site to light, or from light back to the default. */
export function toggleLight(settings, site) {
  if (modeFor(settings, site) === 'light') return setSiteMode(settings, site, settings.enabled ? 'dark' : 'original');
  return setSiteMode(settings, site, 'light');
}

/** The theme in the shape `DarkReader.enable` takes. */
export function themeOf(settings) {
  const theme = {};
  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    theme[key] = Math.min(max, Math.max(min, Number(settings.theme[key])));
  }
  return theme;
}
