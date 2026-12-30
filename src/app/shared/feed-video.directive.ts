import { Directive, ElementRef, NgZone, OnDestroy, OnInit, Renderer2, inject } from '@angular/core';
import { I18nService } from '../i18n/i18n.service';

/** Sound is off until someone turns it on; then it stays on for the next videos (like Instagram). */
let soundOn = false;
const players = new Set<FeedVideoDirective>();
/** The video currently playing: starting another one pauses it. */
let playing: FeedVideoDirective | null = null;

export function feedSoundOn(): boolean { return soundOn; }

/**
 * Post videos in the feed behave like Instagram: they loop, start on their own without sound
 * when at least 60% is on screen, and only one plays at a time. A click turns the sound on or off,
 * holding pauses, and there is a thin progress bar plus a full-screen button instead of the
 * browser's controls.
 */
@Directive({ selector: 'video[jynloFeedVideo]', standalone: true })
export class FeedVideoDirective implements OnInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLVideoElement>>(ElementRef);
  private readonly renderer = inject(Renderer2);
  private readonly zone = inject(NgZone);
  private readonly i18n = inject(I18nService, { optional: true });
  private observer?: IntersectionObserver;
  private wrapper?: HTMLElement;
  private sound?: HTMLButtonElement;
  private bar?: HTMLElement;
  private visible = false;
  private held = false;
  private readonly cleanups: Array<() => void> = [];

  private get video(): HTMLVideoElement { return this.host.nativeElement; }
  private t(text: string): string { return this.i18n?.translate?.(text) ?? text; }

  ngOnInit(): void {
    const video = this.video;
    video.removeAttribute('controls');
    video.controls = false;
    video.loop = true;
    video.muted = !soundOn;
    video.playsInline = true;
    video.setAttribute('playsinline', '');
    this.buildOverlay();
    players.add(this);
    this.zone.runOutsideAngular(() => {
      if (typeof IntersectionObserver === 'function') {
        this.observer = new IntersectionObserver(entries => {
          this.visible = entries.some(e => e.isIntersecting && e.intersectionRatio >= 0.6);
          this.update();
        }, { threshold: [0, 0.6, 1] });
        this.observer.observe(video);
      } else {
        this.visible = true;
        this.update();
      }
      const onTime = () => {
        if (this.bar && video.duration > 0) this.bar.style.width = (100 * video.currentTime / video.duration).toFixed(1) + '%';
      };
      const onVisibility = () => this.update();
      video.addEventListener('timeupdate', onTime);
      document.addEventListener('visibilitychange', onVisibility);
      this.cleanups.push(() => video.removeEventListener('timeupdate', onTime));
      this.cleanups.push(() => document.removeEventListener('visibilitychange', onVisibility));
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.cleanups.forEach(fn => fn());
    players.delete(this);
    if (playing === this) playing = null;
    try { this.video.pause(); } catch { /* gone */ }
    // Angular removes the <video> itself; the wrapper with the buttons must go with it.
    this.wrapper?.remove();
  }

  /** Plays while on screen, the page is visible and nobody is holding it; pauses otherwise. */
  private update(): void {
    const video = this.video;
    const should = this.visible && !this.held && !document.hidden;
    if (should) {
      if (playing && playing !== this) playing.video.pause();
      playing = this;
      video.muted = !soundOn;
      const started = video.play();
      // Browsers refuse sound without a click: fall back to muted instead of not playing.
      if (started && typeof started.catch === 'function') {
        started.catch(() => { if (!video.muted) { video.muted = true; setSound(false); void video.play().catch(() => undefined); } });
      }
    } else {
      video.pause();
      if (playing === this) playing = null;
    }
  }

  private buildOverlay(): void {
    const video = this.video;
    const r = this.renderer;
    const parent = video.parentNode;
    if (!parent) return;
    const wrapper = r.createElement('div') as HTMLElement;
    r.addClass(wrapper, 'jynlo-feed-video');
    r.insertBefore(parent, wrapper, video);
    r.appendChild(wrapper, video);
    this.wrapper = wrapper;

    const sound = r.createElement('button') as HTMLButtonElement;
    sound.type = 'button';
    r.addClass(sound, 'jynlo-feed-video__sound');
    r.appendChild(wrapper, sound);
    this.sound = sound;

    const full = r.createElement('button') as HTMLButtonElement;
    full.type = 'button';
    r.addClass(full, 'jynlo-feed-video__full');
    full.textContent = '⛶';
    full.setAttribute('aria-label', this.t('Ver o vídeo em ecrã inteiro'));
    r.appendChild(wrapper, full);

    const track = r.createElement('div') as HTMLElement;
    r.addClass(track, 'jynlo-feed-video__track');
    const bar = r.createElement('div') as HTMLElement;
    r.addClass(bar, 'jynlo-feed-video__bar');
    r.appendChild(track, bar);
    r.appendChild(wrapper, track);
    this.bar = bar;
    this.paintSound();

    let holdTimer: ReturnType<typeof setTimeout> | undefined;
    let wasHeld = false;
    const down = () => { wasHeld = false; holdTimer = setTimeout(() => { wasHeld = true; this.held = true; this.update(); }, 220); };
    const up = () => { if (holdTimer) clearTimeout(holdTimer); if (this.held) { this.held = false; this.update(); } };
    const click = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
      if (wasHeld) { wasHeld = false; return; }
      setSound(!soundOn);
    };
    this.cleanups.push(r.listen(video, 'pointerdown', down));
    this.cleanups.push(r.listen(video, 'pointerup', up));
    this.cleanups.push(r.listen(video, 'pointerleave', up));
    this.cleanups.push(r.listen(video, 'pointercancel', up));
    this.cleanups.push(r.listen(video, 'click', click));
    this.cleanups.push(r.listen(sound, 'click', click));
    this.cleanups.push(r.listen(full, 'click', (event: Event) => {
      event.stopPropagation();
      const v = video as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
      if (v.requestFullscreen) void v.requestFullscreen().catch(() => undefined);
      else v.webkitEnterFullscreen?.();
    }));
  }

  paintSound(): void {
    if (!this.sound) return;
    this.sound.textContent = soundOn ? '🔊' : '🔇';
    this.sound.setAttribute('aria-label', this.t(soundOn ? 'Desligar o som do vídeo' : 'Ligar o som do vídeo'));
    this.sound.setAttribute('aria-pressed', String(soundOn));
    if (playing === this) this.video.muted = !soundOn;
  }
}

function setSound(on: boolean): void {
  soundOn = on;
  players.forEach(p => p.paintSound());
}
