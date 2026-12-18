// Lee CHANGELOG.md (o CHANGELOG.en.md en inglés; se incluye en el build como texto) y lo convierte en versiones con sus
// cambios para la ventana "Changelog" del menú. Formato: Keep a Changelog
//   ## [0.1.1] - 2026-12-16   ← versión y fecha
//   texto suelto               ← introducción
//   ### Agregado               ← grupo
//   - item                     ← cambio (admite **negrita**, `código` y [links](https://…))
//     - subitem                ← con sangría: queda anidado bajo el item anterior

import rawEn from '../../CHANGELOG.en.md?raw';
import raw from '../../CHANGELOG.md?raw';
import { getLang, t, type Lang } from '../i18n';

export interface ReleaseItem {
  text: string;
  /** Subitems (líneas con sangría debajo del item). */
  sub: string[];
}

export interface ReleaseGroup {
  title: string;
  items: ReleaseItem[];
}

export interface Release {
  version: string;
  date?: string;
  intro: string[];
  groups: ReleaseGroup[];
}

export function parseChangelog(md: string): Release[] {
  const out: Release[] = [];
  let cur: Release | null = null;
  let group: ReleaseGroup | null = null;
  for (const line0 of md.split(/\r?\n/)) {
    const line = line0.trimEnd();
    const head = /^## \[([^\]]+)\](?:\s*-\s*(\S+))?/.exec(line);
    if (head) {
      cur = { version: head[1], date: head[2], intro: [], groups: [] };
      group = null;
      out.push(cur);
      continue;
    }
    if (!cur) continue;
    if (/^\[[^\]]+\]:\s/.test(line)) continue; // links de comparación al pie
    const sub = /^### (.+)/.exec(line);
    if (sub) {
      group = { title: sub[1].trim(), items: [] };
      cur.groups.push(group);
      continue;
    }
    const item = /^(\s*)[-*] (.+)/.exec(line);
    if (item) {
      if (!group) {
        group = { title: t('Cambios', 'Changes'), items: [] };
        cur.groups.push(group);
      }
      const last = group.items[group.items.length - 1];
      if (item[1].length >= 2 && last) last.sub.push(item[2].trim());
      else group.items.push({ text: item[2].trim(), sub: [] });
      continue;
    }
    if (line.trim() && !line.startsWith('#')) {
      const last = group?.items[group.items.length - 1];
      if (last && /^\s{2,}/.test(line0)) {
        if (last.sub.length) last.sub[last.sub.length - 1] += ' ' + line.trim();
        else last.text += ' ' + line.trim();
      } else cur.intro.push(line.trim());
    }
  }
  // "Sin publicar" sólo aparece si tiene algo anotado
  return out.filter((r) => r.groups.some((g) => g.items.length) || r.intro.length);
}

const cache: Partial<Record<Lang, Release[]>> = {};
export function releases(): Release[] {
  const lang = getLang();
  return (cache[lang] ??= parseChangelog(lang === 'en' ? rawEn : raw));
}

const MONTHS = { es: 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' '), en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ') };
/** "2026-12-16" → "16 dic 2026" / "16 Dec 2026". */
export function fmtDate(iso?: string): string {
  const m = iso && /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso ?? '';
  return `${Number(m[3])} ${MONTHS[getLang()][Number(m[2]) - 1]} ${m[1]}`;
}
