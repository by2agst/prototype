// Tiny i18n, no dependency. Used by the browser and by Node (rules.js, trace.js, server.mjs, check.mjs).
// Messages created on the server or in pure logic are stored language-neutral as {key, vars} (see msg) and translated only when shown,
// so a row saved while the UI was Indonesian reads correctly after switching to English.
import { DICT } from './locales.js';

export const LANGS = { id: 'Indonesia', en: 'English' };
export const DEFAULT_LANG = 'id';
let current = DEFAULT_LANG;

export const getLang = () => current;
export const setLang = (lang) => { if (DICT[lang]) current = lang; return current; };
export const isLang = (lang) => Object.hasOwn(DICT, lang);

/**
 * t('key', {n: 2}): replaces {name}. A var value starting with "@" is another key (translated too).
 * If vars.n is 1 and "key_one" exists in the language, that singular form is used (English only needs it).
 */
export function t(key, vars = {}, lang = current) {
  const dict = DICT[lang] || DICT[DEFAULT_LANG];
  const raw = (Number(vars.n) === 1 && dict[`${key}_one`]) || dict[key] || DICT[DEFAULT_LANG][key];
  if (raw === undefined) return key; // visible in the UI on purpose: a missing key must be noticed
  return raw.replace(/\{(\w+)\}/g, (_, name) => {
    const v = vars[name];
    return typeof v === 'string' && v.startsWith('@') ? t(v.slice(1), {}, lang) : (v ?? '');
  });
}

/** A language-neutral message. */
export const msg = (key, vars = {}) => ({ key, vars });
/** Text of a message for display. Old rows (before i18n) hold a plain string: shown as they are. */
export const tm = (m, lang = current) => (m && typeof m === 'object' && m.key ? t(m.key, m.vars, lang) : (m ?? ''));
