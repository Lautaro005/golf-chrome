// Idiomas: español (rioplatense) e inglés. Cada texto se escribe al lado de su traducción:
//   t('Crear sala', 'Create room')
// El idioma vigente es un valor de módulo (lo sincroniza el store con `prefs.lang`); la raíz de
// la UI se suscribe a esa preferencia, así que al cambiarla se vuelve a dibujar todo.

export type Lang = 'es' | 'en';
export type LangPref = 'auto' | Lang;
/** Texto en los dos idiomas: [español, inglés]. */
export type Bi = readonly [es: string, en: string];

let current: Lang = 'es';

/** Primer idioma del navegador que tengamos; si no hay ninguno, inglés. */
export function detectLang(prefs: readonly string[] = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language ?? '']): Lang {
  for (const l of prefs) {
    const k = l.toLowerCase().slice(0, 2);
    if (k === 'es' || k === 'en') return k;
  }
  return 'en';
}

export function resolveLang(pref: LangPref): Lang {
  return pref === 'auto' ? detectLang() : pref;
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang) {
  current = lang;
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

export function t(es: string, en: string): string {
  return current === 'en' ? en : es;
}

export function tr(b: Bi): string {
  return current === 'en' ? b[1] : b[0];
}

/** "3 golpes" / "3 strokes". */
export function strokesText(n: number): string {
  return n === 1 ? t('1 golpe', '1 stroke') : t(`${n} golpes`, `${n} strokes`);
}
