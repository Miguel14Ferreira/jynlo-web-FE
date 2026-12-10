import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { AppLanguage, appTranslate, currentAppLanguage } from '../i18n/i18n.service';

export const SEO_SITE_URL = 'https://jynlosports.com';
export const SEO_DEFAULT_TITLE = 'Jynlo — Join the game.';
export const SEO_DEFAULT_DESCRIPTION = 'Jynlo — encontra onde, quando e com quem jogar.';
export const SEO_DEFAULT_IMAGE = `${SEO_SITE_URL}/assets/og-default.png`;

/** Search and share text of the public pages, in English and Spanish (Portuguese is the key). */
const SEO_TEXT: Record<string, { en: string; es: string }> = {
  [SEO_DEFAULT_DESCRIPTION]: { en: 'Jynlo — find where, when and who to play with.', es: 'Jynlo — encuentra dónde, cuándo y con quién jugar.' },
  'Encontra onde, quando e com quem jogar. Descobre jogos de padel, futebol, ténis e muito mais perto de ti.': {
    en: 'Find where, when and who to play with. Discover padel, football, tennis games and much more near you.',
    es: 'Encuentra dónde, cuándo y con quién jugar. Descubre partidos de pádel, fútbol, tenis y mucho más cerca de ti.' },
  'Jynlo para recintos': { en: 'Jynlo for venues', es: 'Jynlo para instalaciones' },
  'Reservas de campos sem custos para clubes e recintos: os jogadores pedem, vocês confirmam e recebem por MB WAY, no local ou na app.': {
    en: 'Free court bookings for clubs and venues: players request, you confirm and get paid by MB WAY, on site or in the app.',
    es: 'Reservas de pistas sin coste para clubes e instalaciones: los jugadores las piden, vosotros las confirmáis y cobráis por MB WAY, en el lugar o en la app.' },
  'Sobre a Jynlo': { en: 'About Jynlo', es: 'Sobre Jynlo' },
  'Conhece a Jynlo, a forma mais simples de encontrar jogos, locais e pessoas para praticar desporto em Portugal.': {
    en: 'Meet Jynlo, the simplest way to find games, places and people to play sport with.',
    es: 'Conoce Jynlo, la forma más sencilla de encontrar partidos, lugares y personas para hacer deporte.' },
  'Contacto': { en: 'Contact', es: 'Contacto' },
  'Fala com a equipa da Jynlo: dúvidas, sugestões e apoio.': {
    en: 'Talk to the Jynlo team: questions, suggestions and support.',
    es: 'Habla con el equipo de Jynlo: dudas, sugerencias y soporte.' },
  'Política de privacidade': { en: 'Privacy Policy', es: 'Política de Privacidad' },
  'Como a Jynlo trata e protege os teus dados pessoais.': {
    en: 'How Jynlo handles and protects your personal data.',
    es: 'Cómo trata y protege Jynlo tus datos personales.' },
  'Termos e condições': { en: 'Terms of Use', es: 'Términos de Uso' },
  'Os termos e condições de utilização da Jynlo.': {
    en: 'The terms of use of Jynlo.', es: 'Los términos de uso de Jynlo.' },
  'Eliminar conta': { en: 'Delete account', es: 'Eliminar cuenta' },
  'Como eliminar a tua conta Jynlo e os dados associados.': {
    en: 'How to delete your Jynlo account and the data linked to it.',
    es: 'Cómo eliminar tu cuenta de Jynlo y los datos asociados.' },
  'Jogos por desporto e cidade': { en: 'Games by sport and city', es: 'Partidos por deporte y ciudad' },
};

/** Search text in the page's language; anything not listed is returned as given. */
export function seoText(text: string, language: AppLanguage = currentAppLanguage()): string {
  if (language === 'pt') return text;
  return SEO_TEXT[text]?.[language] ?? text;
}

const OG_LOCALE: Record<AppLanguage, string> = { pt: 'pt_PT', en: 'en_GB', es: 'es_ES' };

/** Address of one language version: Portuguese has no parameter, the others carry ?lang=. */
export function languageUrl(path: string, language: AppLanguage): string {
  return SEO_SITE_URL + path + (language === 'pt' ? '' : '?lang=' + language);
}

/** Tab titles for signed-in screens (kept out of search results), longest path first. */
const PRIVATE_TITLES: [RegExp, string][] = [
  [/^\/menu\/events\/\d+/, 'Jogo'], [/^\/menu\/events/, 'Jogos'], [/^\/menu\/my-sessions/, 'Os meus jogos'],
  [/^\/menu\/feed/, 'Feed'], [/^\/menu\/discover/, 'Explorar'], [/^\/menu\/venues\/new/, 'Sugerir recinto'],
  [/^\/menu\/venues\/\d+\/manage/, 'Gerir recinto'], [/^\/menu\/venues\/\d+/, 'Recinto'], [/^\/menu\/venues/, 'Recintos'],
  [/^\/menu\/book-court/, 'Reservar campo'], [/^\/menu\/venue-bookings/, 'As minhas reservas'],
  [/^\/menu\/createEvent/, 'Criar jogo'], [/^\/menu\/create/, 'Criar'], [/^\/menu\/edit-profile/, 'Editar perfil'],
  [/^\/menu\/change-password/, 'Alterar palavra-passe'], [/^\/menu\/profiles\/[^/]+/, 'Perfil'], [/^\/menu\/profiles/, 'Jogadores'],
  [/^\/menu\/friendList/, 'Contactos'], [/^\/menu\/first-steps/, 'Primeiros passos'], [/^\/menu\/search/, 'Pesquisar'],
  [/^\/menu\/messages/, 'Mensagens'], [/^\/menu\/groups/, 'Grupos'], [/^\/menu\/notifications/, 'Notificações'],
  [/^\/menu\/teams\/competitions/, 'Torneios'], [/^\/menu\/teams/, 'Equipas'], [/^\/menu\/communities/, 'Comunidades'],
  [/^\/menu\/admin/, 'Administração'], [/^\/login\/registerNewUser/, 'Criar conta'], [/^\/login/, 'Entrar'],
];

/** "Mensagens" for /menu/messages; null for public or unknown pages. */
export function privatePageTitle(path: string): string | null {
  const found = PRIVATE_TITLES.find(([pattern]) => pattern.test(path));
  return found ? found[1] : null;
}

/** Per-route (or per-page) search and sharing metadata. */
export interface SeoConfig {
  /** Page name. The brand is appended; omit it on the home page. */
  title?: string;
  description?: string;
  /** Path for the canonical URL. Defaults to the current path without query or hash. */
  path?: string;
  /** Absolute URL of a 1200x630 share image. */
  image?: string;
  /**
   * `false` writes noindex,nofollow. `true` writes index,follow. Leave it out to
   * keep whatever the route already decided, which suits pages that only refine
   * the title after loading data.
   */
  index?: boolean;
}

/**
 * Keeps the document title, description, canonical link, robots directive and
 * Open Graph / Twitter tags in step with the current page.
 *
 * Routes opt in with `data: { seo: {...} }`. A route with no `seo` data is
 * treated as private or unknown and is marked noindex, so account screens never
 * reach search results by accident.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);

  private started = false;
  private currentTitle = SEO_DEFAULT_TITLE;
  private unread = 0;

  /** The page title without the unread-notification badge. */
  get pageTitle(): string {
    return this.currentTitle;
  }

  /**
   * Shows the unread-notification count in the browser tab. It lives here, and
   * not in the navbar, so that changing page never wipes the badge.
   */
  setUnreadCount(count: number): void {
    this.unread = Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
    const title = this.displayTitle();
    if (this.title.getTitle() !== title) this.title.setTitle(title);
  }

  /** Starts following navigation. Safe to call more than once. */
  start(): void {
    if (this.started) return;
    this.started = true;
    this.router.events
      .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
      .subscribe(event => {
        const config = this.routeConfig(this.router.routerState.snapshot.root);
        const path = config?.path ?? this.pathOf(event.urlAfterRedirects);
        const privateTitle = config ? null : privatePageTitle(path);
        this.apply({
          ...(config ?? { index: false }),
          ...(privateTitle ? { title: appTranslate(privateTitle) } : {}),
          path
        });
      });
  }

  apply(config: SeoConfig = {}): void {
    const language = currentAppLanguage();
    const description = seoText(config.description ?? SEO_DEFAULT_DESCRIPTION, language);
    const image = config.image ?? SEO_DEFAULT_IMAGE;
    const fullTitle = config.title ? `${seoText(config.title, language)} · Jynlo` : SEO_DEFAULT_TITLE;
    const path = config.path ?? this.pathOf(this.document.location?.pathname ?? '/');
    const url = languageUrl(path, language);

    this.currentTitle = fullTitle;
    this.title.setTitle(this.displayTitle());
    this.setName('description', description);
    this.setProperty('og:title', fullTitle);
    this.setProperty('og:description', description);
    this.setProperty('og:url', url);
    this.setProperty('og:image', image);
    this.setName('twitter:card', 'summary_large_image');
    this.setName('twitter:title', fullTitle);
    this.setName('twitter:description', description);
    this.setName('twitter:image', image);
    this.setProperty('og:locale', OG_LOCALE[language]);
    this.setCanonical(url);
    if (config.index !== undefined) {
      this.setName('robots', config.index ? 'index,follow' : 'noindex,nofollow');
      this.setAlternates(config.index ? path : null);
    }
  }

  private displayTitle(): string {
    if (this.unread <= 0) return this.currentTitle;
    const badge = this.unread > 99 ? '99+' : String(this.unread);
    // Keep the long-standing wording for the default title.
    return this.currentTitle === SEO_DEFAULT_TITLE
      ? `Jynlo (${badge}) — Join the game.`
      : `(${badge}) ${this.currentTitle}`;
  }

  private routeConfig(root: ActivatedRouteSnapshot): SeoConfig | null {
    let node: ActivatedRouteSnapshot | null = root;
    let found: SeoConfig | null = null;
    while (node) {
      const data = node.data?.['seo'] as SeoConfig | undefined;
      if (data) found = data;
      node = node.firstChild;
    }
    return found;
  }

  private pathOf(url: string): string {
    const path = url.split('#')[0].split('?')[0];
    if (!path || path === '/') return '/';
    return path.replace(/\/+$/, '');
  }

  private setName(name: string, content: string): void {
    this.meta.updateTag({ name, content }, `name='${name}'`);
  }

  private setProperty(property: string, content: string): void {
    this.meta.updateTag({ property, content }, `property='${property}'`);
  }

  /** hreflang links to the three language versions of an indexed page; removed on private pages. */
  private setAlternates(path: string | null): void {
    const head = this.document.head;
    head.querySelectorAll('link[rel="alternate"][hreflang]').forEach(link => link.remove());
    if (path === null) return;
    const versions: [string, string][] = [
      ['pt', languageUrl(path, 'pt')], ['en', languageUrl(path, 'en')],
      ['es', languageUrl(path, 'es')], ['x-default', languageUrl(path, 'pt')]
    ];
    for (const [hreflang, href] of versions) {
      const link = this.document.createElement('link');
      link.setAttribute('rel', 'alternate');
      link.setAttribute('hreflang', hreflang);
      link.setAttribute('href', href);
      head.appendChild(link);
    }
  }

  private setCanonical(url: string): void {
    const head = this.document.head;
    let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      head.appendChild(link);
    }
    link.setAttribute('href', url);
  }
}
