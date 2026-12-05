import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { ChangeDetectionStrategy, AfterViewInit, Component, EventEmitter, HostListener, Input, OnChanges, Output } from '@angular/core';
import { SessionSummary } from '../model/session-summary';

export interface SessionMapSearchArea { latitude: number; longitude: number; radiusKm: number; }
interface Tile { key: string; url: string; left: number; top: number; }
interface MapPin { session: SessionSummary; sessions: SessionSummary[]; left: number; top: number; }
type MapArea = 'mainland' | 'azores' | 'madeira';

/**
 * Public discovery map, deliberately not an exact navigation map.
 * The API supplies coarse cell centres; never replace them with exact venue GPS.
 * OSM tiles are shown using a lightweight slippy-map implementation.
 */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector: 'app-session-discovery-map',
  standalone: true,
  imports: [CommonModule, RouterLink, TranslatePipe],
  template: `
    <div class="jynlo-session-map">
      <div class="jynlo-session-map-toolbar" [attr.aria-label]="'Navegar no mapa de Portugal' | t">
        <button type="button" (click)="showArea('mainland')">{{ 'Continente' | t }}</button>
        <button type="button" (click)="showArea('azores')">{{ 'Açores' | t }}</button>
        <button type="button" (click)="showArea('madeira')">{{ 'Madeira' | t }}</button>
      </div>
      <div class="jynlo-session-map-actions">
        <button type="button" (click)="searchCurrentArea()">{{ '⌕ Pesquisar nesta área' | t }}</button>
        <span>{{ 'Pesquisa aproximada na zona visível' | t }}</span>
      </div>
      <div class="jynlo-session-map-viewport" [attr.aria-label]="'Mapa das zonas aproximadas dos jogos' | t"
        (pointerdown)="startPan($event)" (pointermove)="movePan($event)"
        (pointerup)="stopPan()" (pointercancel)="stopPan()" (lostpointercapture)="stopPan()"
        (wheel)="wheelZoom($event)" (dblclick)="zoomAtEvent($event, 1)">
        <div class="jynlo-session-map-zoom" (pointerdown)="$event.stopPropagation()" (dblclick)="$event.stopPropagation()">
          <button type="button" (click)="zoomBy(1)" [attr.aria-label]="'Aproximar mapa' | t">+</button>
          <button type="button" (click)="zoomBy(-1)" [attr.aria-label]="'Afastar mapa' | t">−</button>
        </div>
        @for (tile of tiles; track tile.key) {
          <img class="jynlo-session-map-tile" [src]="tile.url"
            [style.left.px]="tile.left" [style.top.px]="tile.top" alt="" draggable="false">
        }
        @for (pin of pins; track pin.session.id) {
          <button type="button" class="jynlo-session-map-pin" [style.left.px]="pin.left"
            [style.top.px]="pin.top" [attr.aria-label]="pin.sessions.length > 1 ? ('Ver {{length}} jogos nesta zona' | t:{length: pin.sessions.length}) : ('Ver {{sport}} em {{city}}' | t:{sport: pin.session.sport, city: pin.session.city})"
            [class.jynlo-session-map-pin--cluster]="pin.sessions.length > 1"
            (pointerdown)="$event.stopPropagation()" (click)="selectPin(pin)">
            <span aria-hidden="true">{{ pin.sessions.length > 1 ? pin.sessions.length : '●' }}</span>
          </button>
        }
        @if (selectedGroup.length && selectedPin; as pin) {
          <div class="jynlo-session-map-popup" [class.jynlo-session-map-popup--below]="pin.top < 190"
            [style.left.px]="popupLeft(pin.left)" [style.top.px]="pin.top"
            (pointerdown)="$event.stopPropagation()" (dblclick)="$event.stopPropagation()" (wheel)="$event.stopPropagation()"
            role="dialog" [attr.aria-label]="selectedGroup.length === 1 ? ('Jogo selecionado' | t) : ('{{n}} jogos nesta zona' | t:{n: selectedGroup.length})">
            <button type="button" class="jynlo-session-map-popup-close" (click)="closePopup()" [attr.aria-label]="'Fechar' | t">×</button>
            @if (selectedGroup.length > 1) { <strong class="jynlo-session-map-popup-title">{{ '{{n}} jogos nesta zona' | t:{n: selectedGroup.length} }}</strong> }
            <div class="jynlo-session-map-popup-list">
              @for (session of selectedGroup; track session.id) {
                <div class="jynlo-session-map-popup-item">
                  <b>{{ session.sport }}</b>
                  <small>{{ session.city }} · {{ session.gameDate | date:('dd/MM HH:mm' | t) }}</small>
                  @if (session.maxParticipants) {
                    <small>{{ session.participantCount }}/{{ session.maxParticipants }} · {{ session.priceAmount > 0 ? (session.priceAmount | number:'1.2-2') + ' €' : ('common.free' | t) }}</small>
                  }
                  <a [routerLink]="['/menu/events', session.id]">{{ 'Ver detalhes' | t }} →</a>
                </div>
              }
            </div>
          </div>
        }
      </div>
      <p class="jynlo-session-map-caption">{{ '© OpenStreetMap contributors · Os marcadores indicam zonas aproximadas, não pontos de encontro exatos.' | t }}</p>
      @if (offMap.length) {
        <!-- Like the app: every game found is shown, the ones that cannot be pinned are listed here. -->
        <section class="jynlo-session-map-offmap">
          <h3>{{ 'Fora do mapa · {{n}}' | t:{n: offMap.length} }}</h3>
          <p>{{ 'Jogos só para membros, privados ou sem local exato não aparecem no mapa.' | t }}</p>
          @for (session of offMap; track session.id) {
            <a class="jynlo-session-map-offmap-item" [routerLink]="['/menu/events', session.id]">
              <b>{{ session.sport }}</b>
              <small>{{ session.city }} · {{ session.gameDate | date:('dd/MM HH:mm' | t) }}</small>
              <span aria-hidden="true">→</span>
            </a>
          }
        </section>
      }
      @if (pins.length === 0) {
        <p class="jynlo-session-map-empty">{{ 'Não há jogos com localização pública nesta área. Experimenta outra região ou consulta a lista.' | t }}</p>
      }
    </div>
  `,
  styles: [`
    .jynlo-session-map-offmap{display:grid;gap:8px;margin-top:14px}
    .jynlo-session-map-offmap h3{margin:0;font-size:13px;font-weight:900;letter-spacing:.04em;text-transform:uppercase;color:#9fb8bb}
    .jynlo-session-map-offmap p{margin:0 0 4px;font-size:13px;color:#9fb8bb}
    .jynlo-session-map-offmap-item{display:flex;align-items:center;gap:10px;min-height:52px;padding:10px 14px;border-radius:14px;
      border:1px solid rgba(90,206,189,.18);background:rgba(2,29,39,.46);color:#f6fffb;text-decoration:none}
    .jynlo-session-map-offmap-item small{flex:1;color:#b8dce0}
    .jynlo-session-map-offmap-item span{color:#5eead4;font-weight:900}
    .jynlo-session-map{display:grid;gap:.7rem;min-width:0}
    .jynlo-session-map-toolbar{display:flex;flex-wrap:wrap;gap:.4rem}
    .jynlo-session-map-toolbar button{background:#0d3443;border:1px solid #257485;border-radius:.6rem;color:#f4fbfd;padding:.45rem .7rem;cursor:pointer;font-weight:700}
    .jynlo-session-map-actions{display:flex;flex-wrap:wrap;align-items:center;gap:.65rem}
    .jynlo-session-map-actions button{border:0;border-radius:.65rem;padding:.65rem .85rem;background:#1acdbb;color:#062933;font-weight:900;cursor:pointer}
    .jynlo-session-map-actions span{color:#b4cdd5;font-size:.75rem}
    .jynlo-session-map-toolbar button:hover,.jynlo-session-map-toolbar button:focus-visible{background:#176175}
    .jynlo-session-map-viewport{height:420px;overflow:hidden;position:relative;background:#133f4b;border:1px solid #276074;border-radius:1rem;touch-action:none;user-select:none;cursor:grab}
    .jynlo-session-map-viewport:active{cursor:grabbing}
    .jynlo-session-map-zoom{position:absolute;top:10px;right:10px;z-index:3;display:grid;border-radius:.6rem;overflow:hidden;border:1px solid #257485;box-shadow:0 4px 14px rgba(0,0,0,.35)}
    .jynlo-session-map-zoom button{width:36px;height:36px;border:0;background:#0d3443;color:#f4fbfd;font-size:1.2rem;font-weight:800;cursor:pointer}
    .jynlo-session-map-zoom button+button{border-top:1px solid #257485}
    .jynlo-session-map-zoom button:hover{background:#176175}
    .jynlo-session-map-tile{position:absolute;width:256px;height:256px;max-width:none;pointer-events:none}
    .jynlo-session-map-pin{position:absolute;transform:translate(-50%,-100%);z-index:1;border:2px solid #f6fffe;border-radius:100%;width:26px;height:26px;background:#00bca9;color:#002b30;display:grid;place-items:center;cursor:pointer;box-shadow:0 3px 12px #052d46a8}
    .jynlo-session-map-pin--cluster{width:38px;height:38px;background:#17d5c7;font-weight:900;font-size:.9rem}
    .jynlo-session-map-pin:hover,.jynlo-session-map-pin:focus-visible{background:#fff;transform:translate(-50%,-100%) scale(1.18)}
    .jynlo-session-map-caption,.jynlo-session-map-empty{font-size:.76rem;color:#bad0d7;margin:0;line-height:1.5}
    .jynlo-session-map-popup{position:absolute;z-index:4;width:240px;transform:translate(-50%,calc(-100% - 36px));padding:.7rem .8rem;border-radius:.8rem;border:1px solid #2e7080;background:#0b2a38;box-shadow:0 10px 30px rgba(0,0,0,.5);cursor:default;color:#f4fbfd}
    .jynlo-session-map-popup--below{transform:translate(-50%,10px)}
    .jynlo-session-map-popup-close{position:absolute;top:4px;right:6px;border:0;background:transparent;color:#bad0d7;font-size:1.1rem;cursor:pointer}
    .jynlo-session-map-popup-title{display:block;font-size:.85rem;margin-bottom:.4rem;padding-right:1rem}
    .jynlo-session-map-popup-list{display:grid;gap:.5rem;max-height:220px;overflow-y:auto}
    .jynlo-session-map-popup-item{display:grid;gap:.15rem;padding-right:1rem}
    .jynlo-session-map-popup-item+.jynlo-session-map-popup-item{border-top:1px solid #1f4c5c;padding-top:.5rem}
    .jynlo-session-map-popup-item small{color:#abcbd0;font-size:.78rem}
    .jynlo-session-map-popup-item a{margin-top:.3rem;justify-self:start;padding:.35rem .7rem;border-radius:999px;background:#2ce0c6;color:#053e3c;font-weight:800;font-size:.8rem;text-decoration:none}
    .jynlo-session-map-group{display:grid;gap:.65rem;padding:.8rem;border-radius:.8rem;border:1px solid #245669;background:rgba(12,42,56,.6)}
    .jynlo-session-map-group-list{display:grid;gap:.35rem;max-height:270px;overflow-y:auto}
    .jynlo-session-map-group-list a{display:flex;align-items:center;justify-content:space-between;gap:1rem;padding:.6rem;color:#f4fbfd;border-radius:.6rem;text-decoration:none;background:rgba(255,255,255,.05)}
    .jynlo-session-map-group-list a:hover,.jynlo-session-map-group-list a:focus-visible{background:rgba(30,215,201,.17)}
    .jynlo-session-map-group-list a span:first-child{display:grid;gap:.2rem}
    .jynlo-session-map-group-list small{color:#abcbd0}
    .jynlo-session-map-selected{display:flex;justify-content:space-between;gap:1rem;align-items:center;border:1px solid #245669;border-radius:.8rem;padding:.75rem}
    .jynlo-session-map-selected div{display:grid;gap:.2rem;min-width:0}
    .jynlo-session-map-selected span{font-size:.79rem;color:#9cc4cf}
    .jynlo-session-map-selected a{white-space:nowrap;color:#3ce5d2;font-weight:800}
  `]
})
export class SessionDiscoveryMapComponent implements OnChanges, AfterViewInit {
  @Input() sessions: SessionSummary[] = [];
  @Output() searchArea = new EventEmitter<SessionMapSearchArea>();
  tiles: Tile[] = [];
  pins: MapPin[] = [];
  selected: SessionSummary | null = null;
  selectedGroup: SessionSummary[] = [];
  get offMap(): SessionSummary[] {
    return (this.sessions || []).filter(session => !(session.privateGame !== true && session.audience !== 'COMMUNITY_ONLY' &&
      typeof session.latitude === 'number' && typeof session.longitude === 'number' &&
      Number.isFinite(session.latitude) && Number.isFinite(session.longitude)));
  }
  private center = { latitude: 39.5, longitude: -8.0 };
  private zoom = 7;
  private width = 850;
  private readonly height = 420;
  private drag: { x: number; y: number; lat: number; lon: number } | null = null;

  ngAfterViewInit(): void { this.update(); }

  ngOnChanges(): void {
    if (this.selected && !this.sessions.some(s => s.id === this.selected?.id)) this.selected = null;
    this.selectedGroup = this.selectedGroup.filter(old => this.sessions.some(s => s.id === old.id));
    this.update();
  }

  @HostListener('window:resize')
  resize(): void {
    this.update();
  }

  showArea(area: MapArea): void {
    const target = {
      mainland: { latitude: 39.5, longitude: -8.0, zoom: 7 },
      azores: { latitude: 38.5, longitude: -28.0, zoom: 7 },
      madeira: { latitude: 32.7, longitude: -16.9, zoom: 9 }
    }[area];
    this.center = { latitude: target.latitude, longitude: target.longitude };
    this.zoom = target.zoom;
    this.selected = null;
    this.selectedGroup = [];
    this.update();
  }

  zoomBy(delta: number): void {
    this.zoom = Math.max(4, Math.min(13, this.zoom + delta));
    this.update();
  }

  /** Mouse wheel / trackpad zoom, keeping the point under the cursor in place. */
  private wheelAccumulator = 0;
  wheelZoom(event: WheelEvent): void {
    event.preventDefault();
    this.wheelAccumulator += event.deltaY;
    if (Math.abs(this.wheelAccumulator) < 60) return;
    const delta = this.wheelAccumulator < 0 ? 1 : -1;
    this.wheelAccumulator = 0;
    this.zoomAtEvent(event, delta);
  }

  zoomAtEvent(event: MouseEvent, delta: number): void {
    const next = Math.max(4, Math.min(13, this.zoom + delta));
    if (next === this.zoom) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const dx = event.clientX - rect.left - rect.width / 2;
    const dy = event.clientY - rect.top - rect.height / 2;
    // Point under the cursor before zooming.
    const centre = this.project(this.center.latitude, this.center.longitude);
    const point = this.unproject(centre.x + dx, centre.y + dy);
    this.zoom = next;
    const after = this.project(point.latitude, point.longitude);
    const c = this.unproject(after.x - dx, after.y - dy);
    this.center = { latitude: Math.max(-85, Math.min(85, c.latitude)), longitude: Math.max(-180, Math.min(180, c.longitude)) };
    this.update();
  }

  private unproject(x: number, y: number): { latitude: number; longitude: number } {
    const scale = 256 * 2 ** this.zoom;
    return { longitude: x / scale * 360 - 180,
      latitude: 180 / Math.PI * (2 * Math.atan(Math.exp(Math.PI * (1 - 2 * y / scale))) - Math.PI / 2) };
  }

  /** Emit only after an explicit user click, never during pan/zoom. */
  searchCurrentArea(): void {
    const latitude = this.center.latitude;
    const longitude = this.center.longitude;
    // Cover the viewport approximately with a radius around its centre.
    // Backend applies its existing coarse-grained distance privacy policy.
    const kmPerPixel = 156.543 * Math.cos(latitude * Math.PI / 180) / 2 ** this.zoom;
    const radiusKm = Math.max(5, Math.min(500,
      Math.ceil(Math.hypot(this.width / 2, this.height / 2) * kmPerPixel)));
    this.searchArea.emit({latitude, longitude, radiusKm});
  }

  get selectedPin(): MapPin | null {
    const id = this.selected?.id;
    return id == null ? null : this.pins.find(pin => pin.sessions.some(s => s.id === id)) ?? null;
  }

  /** Keep the card inside the map horizontally. */
  popupLeft(left: number): number {
    return Math.max(128, Math.min(this.width - 128, left));
  }

  closePopup(): void { this.selected = null; this.selectedGroup = []; }

  select(session: SessionSummary): void { this.selected = session; this.selectedGroup = [session]; }

  selectPin(pin: MapPin): void {
    this.selected = pin.session;
    this.selectedGroup = [...pin.sessions].sort((a,b) => Date.parse(a.gameDate) - Date.parse(b.gameDate));
  }

  startPan(event: PointerEvent): void {
    if (event.button !== 0) return;
    const target = event.currentTarget as HTMLElement;
    this.drag = { x: event.clientX, y: event.clientY, lat: this.center.latitude, lon: this.center.longitude };
    target.setPointerCapture(event.pointerId);
  }

  movePan(event: PointerEvent): void {
    if (!this.drag) return;
    const scale = 256 * 2 ** this.zoom;
    const initial = this.project(this.drag.lat, this.drag.lon);
    const movedX = initial.x - (event.clientX - this.drag.x);
    const movedY = initial.y - (event.clientY - this.drag.y);
    const lon = movedX / scale * 360 - 180;
    const lat = 180 / Math.PI * (2 * Math.atan(Math.exp(Math.PI * (1 - 2 * movedY / scale))) - Math.PI / 2);
    this.center = { latitude: Math.max(-85, Math.min(85, lat)), longitude: Math.max(-180, Math.min(180, lon)) };
    this.update();
  }

  stopPan(): void { this.drag = null; }

  private project(latitude: number, longitude: number): { x: number; y: number } {
    const size = 256 * 2 ** this.zoom;
    const clamped = Math.max(-85.051128, Math.min(85.051128, latitude));
    const sin = Math.sin(clamped * Math.PI / 180);
    return { x: (longitude + 180) / 360 * size,
      y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size };
  }

  private update(): void {
    // The map's container width varies with the Explore grid and viewport.
    const element = typeof document === 'undefined' ? null : document.querySelector('.jynlo-session-map-viewport');
    this.width = element?.clientWidth || this.width;
    const centre = this.project(this.center.latitude, this.center.longitude);
    const left = centre.x - this.width / 2, top = centre.y - this.height / 2;
    const max = 2 ** this.zoom;
    const tiles: Tile[] = [];
    for (let x = Math.floor(left / 256); x <= Math.floor((left + this.width) / 256); x++) {
      for (let y = Math.floor(top / 256); y <= Math.floor((top + this.height) / 256); y++) {
        if (y < 0 || y >= max) continue;
        const wrappedX = ((x % max) + max) % max;
        tiles.push({ key: `${this.zoom}-${x}-${y}`,
          url: `https://tile.openstreetmap.org/${this.zoom}/${wrappedX}/${y}.png`,
          left: x * 256 - left, top: y * 256 - top });
      }
    }
    this.tiles = tiles;
    const visible = this.sessions.filter(session =>
      session.privateGame !== true && session.audience !== 'COMMUNITY_ONLY' &&
      typeof session.latitude === 'number' && typeof session.longitude === 'number' &&
      Number.isFinite(session.latitude) && Number.isFinite(session.longitude) &&
      Math.abs(session.latitude) <= 90 && Math.abs(session.longitude) <= 180
    ).map(session => {
      const point = this.project(session.latitude!, session.longitude!);
      return { session, left: point.x - left, top: point.y - top };
    }).filter(pin => pin.left >= 0 && pin.left <= this.width && pin.top >= 0 && pin.top <= this.height);
    // Cluster in screen-space. Pins sharing a public coarse cell never overlap,
    // and distinct nearby cells merge as the user zooms out.
    const cells = new Map<string, MapPin>();
    const cellSize = 54;
    for (const marker of visible) {
      const key = `${Math.floor(marker.left / cellSize)}:${Math.floor(marker.top / cellSize)}`;
      const existing = cells.get(key);
      if (existing) {
        const count = existing.sessions.length;
        existing.left = (existing.left * count + marker.left) / (count + 1);
        existing.top = (existing.top * count + marker.top) / (count + 1);
        existing.sessions.push(marker.session);
      } else {
        cells.set(key, { ...marker, sessions: [marker.session] });
      }
    }
    this.pins = [...cells.values()];
  }
}
