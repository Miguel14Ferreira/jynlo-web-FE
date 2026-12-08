/**
 * «Claro» for the website, built from the dark design at runtime (same rules as the app):
 * every CSS rule that sets a colour gets a twin under html[data-theme="light"] with the
 * light version of that colour. Lazily loaded component styles are converted as they arrive.
 */
type Rgba = { r: number; g: number; b: number; a: number; kind: 'hex' | 'rgba' };

function parse(input: string): Rgba | null {
  const s = input.trim();
  let m = /^#([0-9a-f]{3,4})$/i.exec(s);
  if (m) { const h = m[1]; return { r: parseInt(h[0] + h[0], 16), g: parseInt(h[1] + h[1], 16), b: parseInt(h[2] + h[2], 16), a: h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1, kind: 'hex' }; }
  m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(s);
  if (m) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: m[2] ? parseInt(m[2], 16) / 255 : 1, kind: 'hex' };
  m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+%?)\s*)?\)$/i.exec(s);
  if (m) { const a = m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4]; return { r: +m[1], g: +m[2], b: +m[3], a, kind: 'rgba' }; }
  return null;
}
function toHsl(r: number, g: number, b: number) {
  r /= 255; g /= 255; b /= 255; const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2; let h = 0, s = 0;
  if (max !== min) { const d = max - min; s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6; }
  return { h, s, l };
}
function toRgb(h: number, s: number, l: number) {
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t: number) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; };
  return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => Math.round(v * 255));
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function lightColor(input: string): string {
  const c = parse(input); if (!c) return input;
  const max = Math.max(c.r, c.g, c.b);
  if (max <= 24 && (c.a < 1 || (c.r === c.g && c.g === c.b))) return input; // scrims and media black
  const { h, s, l } = toHsl(c.r, c.g, c.b);
  let hh = h, ss = s, ll = l;
  if (l < 0.32) { const base = l < 0.10 ? 0.945 : l < 0.15 ? 0.995 : 0.93 - (l - 0.15) * 0.3; ss = Math.min(s * 0.4, 0.25); ll = clamp(base - (l >= 0.15 && s > 0.5 ? 0.05 : 0), 0.84, 1); }
  else if (l > 0.78) { ss = Math.min(s * 0.7, 0.4); ll = clamp((1 - l) * 1.25 + 0.08, 0.08, 0.4); }
  else { ll = clamp(l * 0.5, 0.22, 0.36); }
  const [r, g, b] = toRgb(hh, ss, ll);
  if (c.kind === 'rgba' || c.a < 1) return `rgba(${r},${g},${b},${+c.a.toFixed(3)})`;
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

/** «Escuro»: the same design on (near) black — darks get darker and less coloured; text and accents stay. */
export function blackColor(input: string): string {
  const c = parse(input); if (!c) return input;
  const { h, s, l } = toHsl(c.r, c.g, c.b);
  if (l >= 0.32) return input;
  const [r, g, b] = toRgb(h, Math.min(s * 0.45, 0.3), clamp(l * 0.42, 0, 0.14));
  if (c.kind === 'rgba' || c.a < 1) return `rgba(${r},${g},${b},${+c.a.toFixed(3)})`;
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

const COLOR = /#[0-9a-fA-F]{8}\b|#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3,4}\b|rgba?\([^)]*\)|\bwhite\b|\bblack\b/g;
function mapValue(value: string, map: (c: string) => string): string {
  return value.replace(COLOR, m => m === 'white' ? map('#ffffff') : m === 'black' ? map('#000000') : map(m));
}
export function lightValue(value: string): string { return mapValue(value, lightColor); }

/**
 * Sport palette (designer feedback, Dec 2026; same rule as the app): the accents keep the logo's teal; the navy
 * darks become a near-black with a touch of green (the «crypto» feel came from the navy). Other hues are untouched. All three themes use it.
 */
export function sportColor(input: string): string {
  const c = parse(input); if (!c) return input;
  const { h, s, l } = toHsl(c.r, c.g, c.b);
  const deg = h * 360;
  if (s < 0.08 || deg < 155 || deg > 215) return input;
  let next: [number, number, number];
  // Strong mid-dark teals (buttons like #0f766e) are accents, not page backgrounds: keep them.
  if (l < 0.30 && l >= 0.16 && s >= 0.55) return input;
  if (l < 0.30) next = [160 / 360, Math.min(s, 0.45) * 0.5, l];
  else if (l > 0.78) next = [160 / 360, s * 0.55, l];
  else if (s < 0.45) next = [165 / 360, s * 0.55, l];
  else return input; // accents keep the logo's teal
  const [r, g, b] = toRgb(next[0], next[1], next[2]);
  if (c.kind === 'rgba' || c.a < 1) return `rgba(${r},${g},${b},${+c.a.toFixed(3)})`;
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

type Mode = 'light' | 'black' | 'dark';
/** Claro of the sport colour; scrims are judged on the original, so a darkened bar never stays dark. */
function lightSport(c: string): string {
  if (lightColor(c) === c) return c;
  const sport = sportColor(c), out = lightColor(sport);
  return out === sport ? lightColor(c) : out;
}
// Dec 2026: Miguel preferred the original navy + teal, so «Normal» is the stylesheet as written again and
// Claro/Escuro derive from it directly. sportColor/lightSport stay available but unused.
const MAPS: Record<Mode, (c: string) => string> = {
  light: lightColor, black: blackColor, dark: c => c };
void lightSport;
function prefixSelector(sel: string, mode: Mode): string {
  // «Normal» has no data-theme attribute: its sport twin applies only while no other theme is set.
  const root = mode === 'dark' ? 'html:not([data-theme])' : `html[data-theme="${mode}"]`;
  return sel.split(/,(?![^(]*\))/).map(part => {
    const p = part.trim();
    if (!p) return p;
    if (/^(html|:root)\b/.test(p)) return p.replace(/^(html|:root)/, root);
    return root + ' ' + p;
  }).join(', ');
}
const MEMO: Record<string, Map<string, string>> = { light: new Map(), black: new Map(), dark: new Map() };
const SHORTHANDS = ['background', 'border', 'border-top', 'border-right', 'border-bottom', 'border-left', 'border-color', 'outline'];
/**
 * Chrome reads a background layer that has only a colour (e.g. `gradient, url(...), #052b3b`) back as
 * `initial` in background-image, which is not valid there: the browser then dropped the whole converted
 * declaration and the dark hero stayed dark in «Claro». `none` is the same layer, written validly.
 */
export function themeSafeValue(prop: string, value: string): string {
  return prop === 'background-image' ? value.replace(/(^|,\s*)initial(?=\s*(,|$))/g, '$1none') : value;
}
const BRAND_BUTTON =/(facebook|apple)-(button|login|mark)\b|google-auth/i;
function convertRules(rules: CSSRuleList, mode: Mode): string {
  let out = '';
  for (const rule of Array.from(rules)) {
    if (rule instanceof CSSStyleRule) {
      // Google / Facebook / Apple sign-in buttons keep their official colours in every theme.
      if (BRAND_BUTTON.test(rule.selectorText)) continue;
      let body = '';
      const emit = (prop: string, raw: string) => {
        if (!raw || !COLOR.test(raw)) { COLOR.lastIndex = 0; return; }
        COLOR.lastIndex = 0;
        const value = themeSafeValue(prop, raw);
        const memo = MEMO[mode];
        let next = memo.get(value);
        if (next === undefined) { next = mapValue(value, MAPS[mode]); memo.set(value, next); }
        if (next !== raw) body += `${prop}:${next}${rule.style.getPropertyPriority(prop) ? ' !important' : ''};`;
      };
      for (let i = 0; i < rule.style.length; i++) {
        const prop = rule.style[i];
        emit(prop, rule.style.getPropertyValue(prop));
      }
      // A shorthand that uses var() keeps its value only on the shorthand itself (its longhands read
      // as empty), so those colours were never converted: dark pickers and cards in «Claro».
      for (const shorthand of SHORTHANDS) {
        const value = rule.style.getPropertyValue(shorthand);
        if (value && value.includes('var(')) emit(shorthand, value);
      }
      if (body) out += `${prefixSelector(rule.selectorText, mode)}{${body}}\n`;
    } else if (rule instanceof CSSMediaRule) {
      const inner = convertRules(rule.cssRules, mode);
      if (inner) out += `@media ${rule.conditionText}{${inner}}\n`;
    } else if (typeof CSSSupportsRule !== 'undefined' && rule instanceof CSSSupportsRule) {
      const inner = convertRules(rule.cssRules, mode);
      if (inner) out += `@supports ${rule.conditionText}{${inner}}\n`;
    }
  }
  return out;
}

const done: Record<Mode, WeakSet<CSSStyleSheet>> = { light: new WeakSet(), black: new WeakSet(), dark: new WeakSet() };
const targets: Partial<Record<Mode, HTMLStyleElement>> = {};
function convertAll(): void {
  for (const mode of Object.keys(targets) as Mode[]) {
    const target = targets[mode]!;
    let css = '';
    for (const sheet of Array.from(document.styleSheets)) {
      if (Object.values(targets).includes(sheet.ownerNode as HTMLStyleElement) || done[mode].has(sheet)) continue;
      try { css += convertRules(sheet.cssRules, mode); done[mode].add(sheet); } catch { /* cross-origin sheet */ }
    }
    if (css) target.appendChild(document.createTextNode(css));
  }
}

let observer: MutationObserver | null = null;
/** Starts the converted twin of every stylesheet for one mode (idempotent). */
export function enableThemeStyles(mode: Mode): void {
  if (!targets[mode]) {
    const el = document.createElement('style');
    el.id = 'jynlo-' + mode + '-theme';
    document.head.appendChild(el);
    targets[mode] = el;
  }
  convertAll();
  if (!observer) {
    observer = new MutationObserver(mutations => {
      const ours = Object.values(targets).filter((el): el is HTMLStyleElement => !!el);
      // Our own moves also trigger this observer: ignore them, or two theme sheets keep swapping places forever
      // (that endless loop is what froze the page when switching theme).
      const foreign = mutations.some(m => [...Array.from(m.addedNodes), ...Array.from(m.removedNodes)]
        .some(n => !ours.includes(n as HTMLStyleElement)));
      if (!foreign) return;
      // Keep our sheets last, in a fixed order, so they win over newly added component styles.
      const tail = Array.from(document.head.children).slice(-ours.length);
      if (ours.some((el, i) => tail[i] !== el)) for (const el of ours) document.head.appendChild(el);
      convertAll();
    });
    observer.observe(document.head, { childList: true });
  }
}
export function enableLightStyles(): void { enableThemeStyles('light'); }

/** «Claro», «Normal» (the original dark teal), «Escuro» (near black) or «Automático». */
export type ThemeChoice = 'light' | 'dark' | 'black' | 'system';
const KEY = 'jynlo-theme';
export function themeChoice(): ThemeChoice {
  try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' || v === 'black' ? v : 'system'; } catch { return 'system'; }
}
/** Applies «Automático», «Claro» or «Escuro» right away (no reload needed on the website). */
export function applyTheme(choice: ThemeChoice = themeChoice()): void {
  try { localStorage.setItem(KEY, choice); } catch { /* storage disabled */ }
  const light = choice === 'light' || (choice === 'system' && window.matchMedia?.('(prefers-color-scheme: light)').matches);
  if (light) { enableLightStyles(); document.documentElement.setAttribute('data-theme', 'light'); document.documentElement.style.colorScheme = 'light'; }
  else if (choice === 'black') { enableThemeStyles('black'); document.documentElement.setAttribute('data-theme', 'black'); document.documentElement.style.colorScheme = 'dark'; }
  else { document.documentElement.removeAttribute('data-theme'); document.documentElement.style.colorScheme = 'dark'; }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#eef3f4' : choice === 'black' ? '#000000' : '#07111f');
}
