import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate } from '../../i18n/i18n.service';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Each layer is locally rendered SVG/canvas text, never untrusted HTML or external assets. */
export interface TeamCrestLayer {
  id:string;kind:'text'|'symbol';text:string;symbol:string;
  x:number;y:number;size:number;rotation:number;color:string;opacity:number;
}
/** Editable, versioned project, compatible with saved version-one emblems. */
export interface TeamCrestDesign {
  version:1|2;
  shape:string;symbol:string;pattern:string;
  primary:string;secondary:string;textColor:string;borderColor:string;
  patternOpacity:number;borderWidth:number;symbolSize:number;symbolY:number;
  showInitials:boolean;innerBorder:boolean;initialsSize:number;initialsY:number;
  customInitials:string;caption:string;
  layers?:TeamCrestLayer[];
}
/** Sport-neutral badge designer. Exports a PNG and its editable model atomically. */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
standalone: true,
  selector: 'app-team-crest-editor',
  imports: [TranslatePipe, CommonModule, FormsModule],
  template: `
    <section class="crest-editor" [attr.aria-label]="'Estúdio de emblemas Jynlo' | t">
      <header class="crest-editor-intro">
        <div><strong>{{ 'Estúdio de emblemas' | t }}</strong>
          <p>{{ 'Constrói a identidade da tua equipa, em qualquer modalidade. Nenhum símbolo ou texto é obrigatório.' | t }}</p>
        </div><span class="crest-label">{{ 'PERSONALIZÁVEL' | t }}</span>
      </header>
      <div class="crest-designer">
        <div class="crest-preview">
          <svg #drawingBoard viewBox="0 0 320 360" role="img" (pointermove)="moveLayer($event)"
               (pointerup)="finishLayerDrag($event)" (pointercancel)="finishLayerDrag($event)" [attr.aria-label]="('Pré-visualização do emblema da equipa {{teamName}}' | t:{teamName: teamName})">
            <defs>
              <clipPath id="crestDesignClip"><path [attr.d]="shieldPath"/></clipPath>
            </defs>
            <path [attr.d]="shieldPath" [attr.fill]="primary" [attr.stroke]="borderColor" [attr.stroke-width]="borderWidth"/>
            <g clip-path="url(#crestDesignClip)" [attr.opacity]="patternOpacity/100">
              <ng-container [ngSwitch]="pattern">
                <path *ngSwitchCase="'diagonal'" d="M-60 300 L240 -40 L335 15 L35 355 Z" [attr.fill]="secondary"/>
                <g *ngSwitchCase="'stripes'" [attr.fill]="secondary">
                  <rect x="66" y="0" width="38" height="360"/><rect x="141" y="0" width="38" height="360"/><rect x="216" y="0" width="38" height="360"/>
                </g>
                <g *ngSwitchCase="'hoops'" [attr.fill]="secondary">
                  <rect x="0" y="80" width="320" height="35"/><rect x="0" y="165" width="320" height="35"/><rect x="0" y="250" width="320" height="35"/>
                </g>
                <path *ngSwitchCase="'split'" d="M160 0H320V360H160Z" [attr.fill]="secondary"/>
                <path *ngSwitchCase="'chevron'" d="M0 75 L160 175 L320 75 V125 L160 225 L0 125 Z" [attr.fill]="secondary"/>
              </ng-container>
            </g>
            <path *ngIf="innerBorder" [attr.d]="shieldPath" fill="none" [attr.stroke]="borderColor" stroke-width="4"
              transform="translate(160 178) scale(.88) translate(-160 -178)"/>
            <text *ngIf="symbol !== 'none'" x="160" [attr.y]="symbolY" dominant-baseline="central"
              text-anchor="middle" [attr.font-size]="symbolSize" font-weight="800"
              [attr.fill]="textColor" font-family="Arial,sans-serif">{{symbolLabel}}</text>
            <text *ngIf="showInitials" x="160" [attr.y]="initialsY" dominant-baseline="central" text-anchor="middle"
              [attr.font-size]="initialsSize" font-weight="900" [attr.fill]="textColor" font-family="Arial,sans-serif">{{initials}}</text>
            <text *ngIf="footerText" x="160" y="286" dominant-baseline="central" text-anchor="middle"
              font-size="16" font-weight="750" [attr.fill]="textColor" font-family="Arial,sans-serif">{{footerText}}</text>
            <g *ngFor="let layer of layers;trackBy:trackLayer" class="crest-layer"
              [class.active]="selectedLayerId===layer.id" [attr.transform]="layerTransform(layer)"
              [attr.opacity]="layer.opacity/100"
              (pointerdown)="startLayerDrag($event,layer.id)">
              <text x="0" y="0" text-anchor="middle" dominant-baseline="central" font-weight="800"
                [attr.font-size]="layer.size" [attr.fill]="layer.color"
                font-family="Arial,sans-serif">{{layerLabel(layer)}}</text>
              <rect *ngIf="selectedLayerId===layer.id" x="-56" y="-32" width="112" height="64"
                rx="6" fill="none" stroke="#84ffda" stroke-width="1.6" stroke-dasharray="4 3" pointer-events="none"/>
            </g>
          </svg>
          <p>{{loadedFromTeam?('Projeto guardado reaberto para edição' | t):('Pré-visualização em tempo real' | t)}}</p>
        </div>
        <div class="crest-fields">
          <section class="crest-wide crest-layer-editor" [attr.aria-label]="'Camadas do emblema' | t">
            <div class="crest-layer-head">
              <strong>{{ 'Camadas livres' | t }} <small>({{layers.length}}/6)</small></strong>
              <span>{{ 'Arrasta os elementos no emblema para os posicionar.' | t }}</span>
            </div>
            <div class="crest-presets">
              <button type="button" [disabled]="disabled||layers.length>=6" (click)="addLayer('text')">{{ '+ Texto' | t }}</button>
              <button type="button" [disabled]="disabled||layers.length>=6" (click)="addLayer('symbol')">{{ '+ Símbolo' | t }}</button>
            </div>
            <div class="crest-layer-stack" *ngIf="layers.length">
              <button type="button" *ngFor="let layer of layers;trackBy:trackLayer"
                [class.selected]="selectedLayerId===layer.id"
                [attr.aria-pressed]="selectedLayerId===layer.id"
                (click)="selectedLayerId=layer.id">{{layer.kind==='text'?(layer.text||('Texto' | t)):layerLabel(layer)}}</button>
            </div>
            <ng-container *ngIf="selectedLayer as layer">
              <div class="crest-layer-settings">
                <label *ngIf="layer.kind==='text'">{{ 'Texto da camada' | t }}
                  <input [(ngModel)]="layer.text" maxlength="18" [disabled]="disabled" [placeholder]="'Texto personalizado' | t">
                </label>
                <label *ngIf="layer.kind==='symbol'">{{ 'Símbolo da camada' | t }}
                  <select [(ngModel)]="layer.symbol" [disabled]="disabled">
                    <option *ngFor="let choice of layerSymbols" [value]="choice.id">{{ choice.label | t }}</option>
                  </select>
                </label>
                <label>{{ 'Cor' | t }} <input type="color" [(ngModel)]="layer.color" [disabled]="disabled"></label>
                <label>{{ 'Tamanho {{size}}' | t:{size: (layer.size)} }} <input type="range" min="18" max="110" step="1" [(ngModel)]="layer.size" [disabled]="disabled"></label>
                <label>{{ 'Rotação {{rotation}}°' | t:{rotation: (layer.rotation)} }} <input type="range" min="-180" max="180" step="5" [(ngModel)]="layer.rotation" [disabled]="disabled"></label>
                <label>{{ 'Opacidade {{opacity}}%' | t:{opacity: (layer.opacity)} }} <input type="range" min="0" max="100" step="5" [(ngModel)]="layer.opacity" [disabled]="disabled"></label>
                <label>{{ 'Horizontal {{x}}' | t:{x: (layer.x)} }} <input type="range" min="24" max="296" step="1" [(ngModel)]="layer.x" [disabled]="disabled"></label>
                <label>{{ 'Vertical {{y}}' | t:{y: (layer.y)} }} <input type="range" min="24" max="330" step="1" [(ngModel)]="layer.y" [disabled]="disabled"></label>
              </div>
              <div class="crest-layer-actions">
                <button type="button" (click)="moveLayerOrder(-1)" [disabled]="disabled||selectedLayerIndex===0">{{ 'Para trás' | t }}</button>
                <button type="button" (click)="moveLayerOrder(1)" [disabled]="disabled||selectedLayerIndex===layers.length-1">{{ 'Para a frente' | t }}</button>
                <button type="button" (click)="duplicateLayer()" [disabled]="disabled||layers.length>=6">{{ 'Duplicar' | t }}</button>
                <button type="button" (click)="removeLayer()" [disabled]="disabled">{{ 'Eliminar camada' | t }}</button>
              </div>
            </ng-container>
          </section>
          <div class="crest-wide" role="group" [attr.aria-label]="'Modelos rápidos de emblema' | t">
            <strong>{{ 'Começar com um estilo' | t }}</strong>
            <div class="crest-presets">
              <button type="button" *ngFor="let preset of presets" [disabled]="disabled"
                (click)="applyPreset(preset.id)">{{ preset.label | t }}</button>
            </div>
          </div>
          <label>{{ 'Formato' | t }}
            <select [(ngModel)]="shape" [disabled]="disabled">
              <option value="shield">{{ 'Escudo clássico' | t }}</option><option value="rounded">{{ 'Escudo arredondado' | t }}</option>
              <option value="circle">{{ 'Circular' | t }}</option><option value="hex">{{ 'Hexágono' | t }}</option>
              <option value="diamond">{{ 'Losango' | t }}</option><option value="square">{{ 'Quadrado' | t }}</option>
              <option value="oval">{{ 'Oval' | t }}</option><option value="banner">{{ 'Estandarte' | t }}</option>
            </select>
          </label>
          <label>{{ 'Elemento central' | t }}
            <select [(ngModel)]="symbol" [disabled]="disabled">
              <option value="none">{{ 'Sem símbolo' | t }}</option><option value="letter">{{ 'Monograma' | t }}</option>
              <option value="star">{{ '★ Estrela' | t }}</option><option value="bolt">{{ '⚡ Raio' | t }}</option>
              <option value="crown">{{ '♛ Coroa' | t }}</option><option value="flame">{{ '🔥 Chama' | t }}</option>
              <option value="heart">{{ '♥ Coração' | t }}</option><option value="trophy">{{ '🏆 Troféu' | t }}</option>
              <option value="ball">{{ '⚽ Futebol' | t }}</option><option value="basketball">{{ '🏀 Basquetebol' | t }}</option>
              <option value="volleyball">{{ '🏐 Voleibol' | t }}</option><option value="tennis">{{ '🎾 Ténis' | t }}</option>
              <option value="rugby">{{ '🏉 Rugby' | t }}</option><option value="badminton">{{ '🏸 Badminton' | t }}</option>
              <option value="cricket">{{ '🏏 Cricket' | t }}</option><option value="hockey">{{ '🏑 Hóquei' | t }}</option>
              <option value="golf">{{ '⛳ Golfe' | t }}</option><option value="cycling">{{ '🚴 Ciclismo' | t }}</option>
              <option value="running">{{ '🏃 Atletismo' | t }}</option><option value="swimming">{{ '🏊 Natação' | t }}</option>
              <option value="boxing">{{ '🥊 Desportos de combate' | t }}</option><option value="target">{{ '🎯 Precisão' | t }}</option>
              <option value="mountain">{{ '⛰ Montanha' | t }}</option><option value="wave">{{ '≈ Ondas' | t }}</option>
            </select>
          </label>
          <label>{{ 'Estilo de fundo' | t }}
            <select [(ngModel)]="pattern" [disabled]="disabled">
              <option value="none">{{ 'Liso' | t }}</option><option value="diagonal">{{ 'Faixa diagonal' | t }}</option>
              <option value="stripes">{{ 'Riscas verticais' | t }}</option><option value="hoops">{{ 'Riscas horizontais' | t }}</option>
              <option value="split">{{ 'Duas metades' | t }}</option><option value="chevron">{{ 'Chevron' | t }}</option>
            </select>
          </label>
          <label>{{ 'Iniciais (até 5)' | t }}
            <input [(ngModel)]="customInitials" maxlength="5" autocomplete="off" [disabled]="disabled" [placeholder]="'Ex.: JYNLO' | t">
          </label>
          <label class="crest-check"><input type="checkbox" [(ngModel)]="showInitials" [disabled]="disabled"> {{ 'Mostrar iniciais' | t }}</label>
          <label class="crest-check"><input type="checkbox" [(ngModel)]="innerBorder" [disabled]="disabled"> {{ 'Aro interior' | t }}</label>
          <label class="crest-wide">{{ 'Texto inferior opcional' | t }}
            <input [(ngModel)]="caption" maxlength="22" autocomplete="off" [disabled]="disabled"
              [placeholder]="'Ex.: DESDE 2026 · LISBOA' | t">
          </label>
          <div class="crest-colors">
            <label>{{ 'Fundo' | t }} <input type="color" [(ngModel)]="primary" [disabled]="disabled"></label>
            <label>{{ 'Padrão' | t }} <input type="color" [(ngModel)]="secondary" [disabled]="disabled"></label>
            <label>{{ 'Texto' | t }} <input type="color" [(ngModel)]="textColor" [disabled]="disabled"></label>
            <label>{{ 'Contorno' | t }} <input type="color" [(ngModel)]="borderColor" [disabled]="disabled"></label>
          </div>
          <label *ngIf="pattern!=='none'" class="crest-wide">{{ 'Intensidade do padrão · {{patternOpacity}}%' | t:{patternOpacity: (patternOpacity)} }}
            <input type="range" min="0" max="100" step="5" [(ngModel)]="patternOpacity" [disabled]="disabled">
          </label>
          <label>{{ 'Largura do contorno · {{borderWidth}}' | t:{borderWidth: (borderWidth)} }}
            <input type="range" min="0" max="14" step="1" [(ngModel)]="borderWidth" [disabled]="disabled">
          </label>
          <label *ngIf="symbol!=='none'">{{ 'Tamanho do símbolo · {{symbolSize}}' | t:{symbolSize: (symbolSize)} }}
            <input type="range" min="30" max="112" step="2" [(ngModel)]="symbolSize" [disabled]="disabled">
          </label>
          <label *ngIf="symbol!=='none'">{{ 'Posição do símbolo' | t }}
            <input type="range" min="85" max="205" step="5" [(ngModel)]="symbolY" [disabled]="disabled">
          </label>
          <label *ngIf="showInitials">{{ 'Tamanho das iniciais · {{initialsSize}}' | t:{initialsSize: (initialsSize)} }}
            <input type="range" min="16" max="54" step="2" [(ngModel)]="initialsSize" [disabled]="disabled">
          </label>
          <label *ngIf="showInitials">{{ 'Posição das iniciais' | t }}
            <input type="range" min="165" max="265" step="5" [(ngModel)]="initialsY" [disabled]="disabled">
          </label>
          <div class="crest-buttons">
            <button type="button" class="crest-reset" [disabled]="disabled" (click)="reset()">{{ 'Repor desenho' | t }}</button>
            <button type="button" class="crest-save" (click)="save()" [disabled]="disabled">
              {{disabled ? ('A guardar…' | t) : ('Guardar emblema da equipa' | t)}}
            </button>
          </div>
          <small *ngIf="error" role="alert">{{error}}</small>
        </div>
      </div>
    </section>
  `,
  styles: [`
    .crest-editor{margin:14px 0;padding:17px;border:1px solid #458e86;border-radius:16px;background:#0b2936;color:#effff9}
    .crest-editor-intro{display:flex;justify-content:space-between;gap:12px;align-items:start}
    .crest-editor-intro strong{font-size:1.05rem}.crest-editor-intro p{margin:5px 0 12px;font-size:.79rem;color:#c2d9d7}
    .crest-label{font-size:.62rem;color:#072e30;background:#6ef0c5;padding:5px 9px;border-radius:7px;font-weight:900}
    .crest-designer{display:grid;grid-template-columns:minmax(180px,300px) minmax(0,1fr);gap:20px;align-items:start}
    .crest-preview{position:sticky;top:18px;padding:14px;border:1px solid #44787e;border-radius:14px;background:radial-gradient(circle,#174d55,#071e2b)}
    .crest-preview svg{display:block;width:100%;height:auto;max-height:330px}
    .crest-preview p{color:#b4d5d8;font-size:.7rem;text-align:center}
    .crest-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
    .crest-fields label{display:grid;gap:5px;font-size:.76rem;font-weight:750;min-width:0}
    .crest-fields select,.crest-fields input:not([type=color]):not([type=checkbox]):not([type=range]){width:100%;min-width:0;box-sizing:border-box;padding:9px;border:1px solid #5a9290;
      border-radius:8px;background:#102d3b;color:white;font:inherit}
    .crest-wide,.crest-colors{grid-column:1/-1}
    .crest-presets{display:flex;gap:7px;flex-wrap:wrap;margin-top:8px}
    .crest-presets button{padding:8px 11px;border:1px solid #478f8a;border-radius:9px;background:#103944;color:#dbfff4;cursor:pointer}
    .crest-presets button:hover{background:#18525b}
    .crest-check{display:flex!important;flex-direction:row;align-items:center;gap:8px!important}
    .crest-check input{accent-color:#55edc4}
    .crest-colors{display:flex;flex-wrap:wrap;gap:12px}
    .crest-colors label{display:flex;align-items:center;gap:7px}
    .crest-colors input{height:33px;width:43px;border:0;cursor:pointer;background:transparent}
    .crest-fields input[type=range]{width:100%;accent-color:#55edc4}
    .crest-layer{cursor:grab;touch-action:none;user-select:none}
    .crest-layer:active{cursor:grabbing}
    .crest-layer-editor{display:grid;gap:10px;padding:12px;border:1px solid #31676f;border-radius:12px;background:#103642}
    .crest-layer-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px}
    .crest-layer-head span{font-size:.72rem;color:#b6d8d8}
    .crest-layer-stack,.crest-layer-actions{display:flex;gap:6px;flex-wrap:wrap}
    .crest-layer-stack button,.crest-layer-actions button{background:#124957;border:1px solid #459b90;color:#e7fff9;border-radius:8px;padding:8px;cursor:pointer}
    .crest-layer-stack button.selected{background:#57e8c0;color:#07333a}
    .crest-layer-settings{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
    .crest-layer-settings label{display:grid;gap:5px;min-width:0}
    .crest-layer-settings input[type=color]{height:35px;width:55px;border:0;background:transparent}
    .crest-layer-actions button:disabled{opacity:.45}
    @media(max-width:450px){.crest-layer-settings{grid-template-columns:1fr}}
    .crest-buttons{grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:stretch}
    .crest-reset{background:#153d4b;color:#d9fff7;border:1px solid #458e86;border-radius:10px;padding:12px;min-height:46px;font-weight:700;cursor:pointer}
    .crest-save{border:1px solid #55edc4;background:#55edc4;color:#062c31;border-radius:10px;padding:12px;min-height:46px;font-weight:850;cursor:pointer}
    @media (max-width:520px){.crest-buttons{grid-template-columns:1fr}}
    .crest-save:disabled{opacity:.6;cursor:wait}
    .crest-fields small{grid-column:1/-1;color:#ffc3c3}
    .crest-fields :is(button,input,select):focus-visible{outline:3px solid #a6ffe0;outline-offset:2px}
    @media(max-width:730px){.crest-designer{grid-template-columns:1fr}.crest-preview{position:static;width:min(260px,100%);box-sizing:border-box;margin:auto}}
    @media(max-width:430px){.crest-fields{grid-template-columns:1fr}.crest-wide,.crest-colors{grid-column:1}}
  `]
})
export class TeamCrestEditorComponent {
  @ViewChild('drawingBoard') drawingBoard?:ElementRef<SVGSVGElement>;
  @Input() teamName='';
  @Input() disabled=false;
  @Input() set savedDesign(raw:string|null|undefined) {
    if(!raw){
      if(this.loadedFromTeam)this.reset();
      this.loadedFromTeam=false;
      return;
    }
    try {
      const design=JSON.parse(raw) as TeamCrestDesign;
      if(![1,2].includes(design.version) || !['shield','rounded','circle','hex','diamond','square','oval','banner'].includes(design.shape))return;
      this.applyDesign(design);
      this.loadedFromTeam=true;
    } catch { this.error=appTranslate('Não foi possível reabrir o desenho guardado.'); }
  }
  @Output() generated=new EventEmitter<{file:File;design:string}>();
  loadedFromTeam=false;
  shape='shield';symbol='none';pattern='none';
  primary='#0D7169';secondary='#F5FFFF';textColor='#FFFFFF';borderColor='#F5FFFF';
  patternOpacity=30;borderWidth=8;symbolSize=76;symbolY=145;
  showInitials=true;innerBorder=true;initialsSize=30;initialsY=225;
  customInitials='';caption='';error='';
  layers:TeamCrestLayer[]=[];
  selectedLayerId:string|null=null;
  private layerSequence=0;
  private dragPointerId:number|null=null;
  private dragOffsetX=0;
  private dragOffsetY=0;
  readonly layerSymbols=[
    {id:'star',label:'★ Estrela'},{id:'bolt',label:'⚡ Raio'},
    {id:'crown',label:'♛ Coroa'},{id:'flame',label:'🔥 Chama'},
    {id:'heart',label:appTranslate('♥ Coração')},{id:'trophy',label:appTranslate('🏆 Troféu')},
    {id:'ball',label:'⚽ Futebol'},{id:'basketball',label:'🏀 Basquetebol'},
    {id:'volleyball',label:'🏐 Voleibol'},{id:'tennis',label:appTranslate('🎾 Ténis')},
    {id:'rugby',label:'🏉 Rugby'},{id:'badminton',label:'🏸 Badminton'},
    {id:'cricket',label:'🏏 Cricket'},{id:'hockey',label:appTranslate('🏑 Hóquei')},
    {id:'golf',label:'⛳ Golfe'},{id:'cycling',label:'🚴 Ciclismo'},
    {id:'running',label:'🏃 Atletismo'},{id:'swimming',label:appTranslate('🏊 Natação')},
    {id:'boxing',label:'🥊 Combate'},{id:'target',label:appTranslate('🎯 Precisão')},
    {id:'mountain',label:'⛰ Montanha'},{id:'wave',label:'≈ Ondas'}
  ];
  get selectedLayer():TeamCrestLayer|undefined{return this.layers.find(l=>l.id===this.selectedLayerId);}
  get selectedLayerIndex():number{return this.layers.findIndex(l=>l.id===this.selectedLayerId);}
  trackLayer(_index:number,layer:TeamCrestLayer):string{return layer.id;}
  layerLabel(layer:TeamCrestLayer):string {
    return layer.kind==='text'?layer.text:this.symbolFor(layer.symbol);
  }
  layerTransform(layer:TeamCrestLayer):string{
    return 'translate('+layer.x+' '+layer.y+') rotate('+layer.rotation+')';
  }
  addLayer(kind:'text'|'symbol'):void{
    if(this.disabled||this.layers.length>=6)return;
    const id='layer-'+(++this.layerSequence);
    this.layers=[...this.layers,{id,kind,text:kind==='text'?'JYNLO':'',symbol:'star',
      x:160,y:155+Math.min(this.layers.length,3)*22,size:48,rotation:0,color:'#FFFFFF',opacity:100}];
    this.selectedLayerId=id;
  }
  duplicateLayer():void{
    const layer=this.selectedLayer;
    if(!layer||this.disabled||this.layers.length>=6)return;
    const id='layer-'+(++this.layerSequence);
    this.layers=[...this.layers,{...layer,id,x:Math.min(296,layer.x+16),y:Math.min(330,layer.y+16)}];
    this.selectedLayerId=id;
  }
  removeLayer():void{
    if(!this.selectedLayer||this.disabled)return;
    this.layers=this.layers.filter(l=>l.id!==this.selectedLayerId);
    this.selectedLayerId=this.layers[this.layers.length-1]?.id||null;
  }
  moveLayerOrder(direction:-1|1):void{
    if(this.disabled)return;
    const from=this.selectedLayerIndex,to=from+direction;
    if(from<0||to<0||to>=this.layers.length)return;
    const next=[...this.layers];
    [next[from],next[to]]=[next[to],next[from]];
    this.layers=next;
  }
  private toBoardPosition(event:PointerEvent):{x:number;y:number}|null{
    const svg=this.drawingBoard?.nativeElement;
    if(!svg)return null;
    const rect=svg.getBoundingClientRect();
    if(!rect.width||!rect.height)return null;
    return {x:(event.clientX-rect.left)*320/rect.width,
      y:(event.clientY-rect.top)*360/rect.height};
  }
  startLayerDrag(event:PointerEvent,id:string):void{
    if(this.disabled)return;
    const layer=this.layers.find(l=>l.id===id);
    const point=this.toBoardPosition(event);
    if(!layer||!point)return;
    this.selectedLayerId=id;
    this.dragPointerId=event.pointerId;
    this.dragOffsetX=layer.x-point.x;
    this.dragOffsetY=layer.y-point.y;
    this.drawingBoard?.nativeElement.setPointerCapture(event.pointerId);
    event.preventDefault();
  }
  moveLayer(event:PointerEvent):void{
    if(event.pointerId!==this.dragPointerId||this.disabled)return;
    const layer=this.selectedLayer,point=this.toBoardPosition(event);
    if(!layer||!point)return;
    layer.x=Math.round(Math.max(24,Math.min(296,point.x+this.dragOffsetX)));
    layer.y=Math.round(Math.max(24,Math.min(330,point.y+this.dragOffsetY)));
  }
  finishLayerDrag(event:PointerEvent):void{
    if(event.pointerId!==this.dragPointerId)return;
    this.dragPointerId=null;
    const svg=this.drawingBoard?.nativeElement;
    if(svg?.hasPointerCapture(event.pointerId))svg.releasePointerCapture(event.pointerId);
  }
  private snapshot():TeamCrestDesign {
    return {version:2,shape:this.shape,symbol:this.symbol,pattern:this.pattern,
      primary:this.primary,secondary:this.secondary,textColor:this.textColor,
      borderColor:this.borderColor,patternOpacity:this.patternOpacity,borderWidth:this.borderWidth,
      symbolSize:this.symbolSize,symbolY:this.symbolY,showInitials:this.showInitials,
      innerBorder:this.innerBorder,initialsSize:this.initialsSize,initialsY:this.initialsY,
      customInitials:this.customInitials,caption:this.caption,
      layers:this.layers.map(layer=>({...layer}))};
  }
  private applyDesign(value:TeamCrestDesign):void {
    this.shape=value.shape;this.symbol=value.symbol;this.pattern=value.pattern;
    this.primary=value.primary;this.secondary=value.secondary;
    this.textColor=value.textColor;this.borderColor=value.borderColor;
    this.patternOpacity=value.patternOpacity;this.borderWidth=value.borderWidth;
    this.symbolSize=value.symbolSize;this.symbolY=value.symbolY;
    this.showInitials=value.showInitials;this.innerBorder=value.innerBorder;
    this.initialsSize=value.initialsSize;this.initialsY=value.initialsY;
    this.customInitials=value.customInitials;this.caption=value.caption;
    this.layers=(value.version===2 && Array.isArray(value.layers)?value.layers:[])
      .slice(0,6).map(layer=>({...layer}));
    this.layerSequence=this.layers.reduce((max,layer)=>Math.max(max,Number(layer.id.replace('layer-',''))||0),0);
    this.selectedLayerId=null;
  }
  readonly presets=[
    {id:'classic',label:'Clássico'},{id:'minimal',label:'Minimalista'},
    {id:'modern',label:'Moderno'},{id:'retro',label:'Retro'},
    {id:'energy',label:'Energia'},{id:'blank',label:appTranslate('Em branco')}
  ];
  applyPreset(id:string):void {
    this.reset();
    switch(id){
      case 'classic':this.symbol='star';this.caption='DESDE 2026';break;
      case 'minimal':this.shape='circle';this.borderWidth=2;this.innerBorder=false;this.showInitials=true;break;
      case 'modern':this.shape='hex';this.pattern='diagonal';this.patternOpacity=35;this.symbol='bolt';break;
      case 'retro':this.shape='rounded';this.pattern='hoops';this.patternOpacity=22;this.primary='#692a28';this.secondary='#f6d891';this.textColor='#fff1d2';this.borderColor='#f6d891';break;
      case 'energy':this.shape='diamond';this.pattern='chevron';this.primary='#142e60';this.secondary='#23dbb0';this.symbol='flame';break;
      case 'blank':this.showInitials=false;this.innerBorder=false;this.borderWidth=0;break;
    }
  }
  get initials():string {
    return (this.customInitials.trim() || this.teamName.split(/\s+/).filter(Boolean).map(s=>s[0]).join(''))
      .replace(/[^\p{L}0-9]/gu,'').toUpperCase().slice(0,5)||'J';
  }
  get footerText():string{return this.caption.trim().slice(0,22);}
  get symbolLabel():string {
    const icons:Record<string,string>={none:'',letter:'◆',star:'★',bolt:'⚡',crown:'♛',flame:'🔥',
      heart:'♥',trophy:'🏆',ball:'⚽',basketball:'🏀',volleyball:'🏐',tennis:'🎾',
      rugby:'🏉',badminton:'🏸',cricket:'🏏',hockey:'🏑',golf:'⛳',cycling:'🚴',
      running:'🏃',swimming:'🏊',boxing:'🥊',target:'🎯',mountain:'⛰',wave:'≈'};
    return icons[this.symbol]||'';
  }
  private symbolFor(symbol:string):string {
    const icons:Record<string,string>={star:'★',bolt:'⚡',crown:'♛',flame:'🔥',
      heart:'♥',trophy:'🏆',ball:'⚽',basketball:'🏀',volleyball:'🏐',tennis:'🎾',
      rugby:'🏉',badminton:'🏸',cricket:'🏏',hockey:'🏑',golf:'⛳',cycling:'🚴',
      running:'🏃',swimming:'🏊',boxing:'🥊',target:'🎯',mountain:'⛰',wave:'≈'};
    return icons[symbol]||'';
  }
  get shieldPath():string {
    switch(this.shape){
      case 'circle':return 'M160 23 A142 142 0 1 1 159.99 23 Z';
      case 'hex':return 'M160 17 L286 89 L286 252 L160 333 L34 252 L34 89 Z';
      case 'diamond':return 'M160 15 L297 169 L160 345 L23 169 Z';
      case 'rounded':return 'M68 27 H252 Q288 27 288 66 V209 Q276 287 160 339 Q44 287 32 209 V66 Q32 27 68 27 Z';
      case 'square':return 'M43 34 H277 V326 H43 Z';
      case 'oval':return 'M160 20 C260 20 293 84 293 180 C293 277 259 340 160 340 C61 340 27 277 27 180 C27 84 60 20 160 20 Z';
      case 'banner':return 'M42 34 H278 V321 L160 261 L42 321 Z';
      default:return 'M42 34 H278 V207 Q269 284 160 340 Q51 284 42 207 Z';
    }
  }
  reset():void {
    this.shape='shield';this.symbol='none';this.pattern='none';
    this.primary='#0D7169';this.secondary='#F5FFFF';this.textColor='#FFFFFF';
    this.borderColor='#F5FFFF';this.patternOpacity=30;this.borderWidth=8;
    this.symbolSize=76;this.symbolY=145;this.showInitials=true;
    this.innerBorder=true;this.initialsSize=30;this.initialsY=225;
    this.customInitials='';this.caption='';this.error='';
    this.layers=[];this.selectedLayerId=null;this.layerSequence=0;this.dragPointerId=null;
  }
  save():void {
    if(this.disabled||typeof document==='undefined')return;
    this.error='';
    // The server enforces the same bounded schema, so reject invalid edits locally first.
    if(!/^[\p{L}0-9]{0,5}$/u.test(this.customInitials)
      || this.caption.length>22 || /[\x00-\x1F]/.test(this.caption)){
      this.error=appTranslate('Verifica as iniciais (até cinco caracteres) e o texto inferior.');
      return;
    }
    if(this.layers.some(layer=>layer.text.length>18 || /[\x00-\x1F]/.test(layer.text)
      || (layer.kind==='text' && !layer.text.trim()))){
      this.error=appTranslate('As camadas de texto devem ter entre 1 e 18 caracteres.');
      return;
    }
    const canvas=document.createElement('canvas');
    canvas.width=512;canvas.height=576;
    const ctx=canvas.getContext('2d');
    if(!ctx){this.error=appTranslate('Este navegador não suporta a criação de emblemas.');return;}
    ctx.scale(1.6,1.6);
    const path=new Path2D(this.shieldPath);
    ctx.fillStyle=this.primary;ctx.fill(path);
    ctx.save();ctx.clip(path);ctx.globalAlpha=this.patternOpacity/100;ctx.fillStyle=this.secondary;
    if(this.pattern==='diagonal'){
      ctx.beginPath();ctx.moveTo(-60,300);ctx.lineTo(240,-40);ctx.lineTo(335,15);ctx.lineTo(35,355);ctx.closePath();ctx.fill();
    }else if(this.pattern==='stripes'){
      [66,141,216].forEach(x=>ctx.fillRect(x,0,38,360));
    }else if(this.pattern==='hoops'){
      [80,165,250].forEach(y=>ctx.fillRect(0,y,320,35));
    }else if(this.pattern==='split'){
      ctx.fillRect(160,0,160,360);
    }else if(this.pattern==='chevron'){
      ctx.beginPath();ctx.moveTo(0,75);ctx.lineTo(160,175);ctx.lineTo(320,75);ctx.lineTo(320,125);
      ctx.lineTo(160,225);ctx.lineTo(0,125);ctx.closePath();ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle=this.borderColor;ctx.lineWidth=this.borderWidth;ctx.stroke(path);
    if(this.innerBorder){
      ctx.save();ctx.translate(160,178);ctx.scale(.88,.88);ctx.translate(-160,-178);
      ctx.strokeStyle=this.borderColor;ctx.lineWidth=4;ctx.stroke(path);ctx.restore();
    }
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=this.textColor;
    if(this.symbol!=='none'){
      ctx.font='800 '+this.symbolSize+'px Arial, sans-serif';
      ctx.fillText(this.symbolLabel,160,this.symbolY,270);
    }
    if(this.showInitials){
      ctx.font='900 '+this.initialsSize+'px Arial, sans-serif';
      ctx.fillText(this.initials,160,this.initialsY,245);
    }
    if(this.footerText){
      ctx.font='750 16px Arial, sans-serif';
      ctx.fillText(this.footerText,160,286,245);
    }
    for(const layer of this.layers){
      ctx.save();
      ctx.translate(layer.x,layer.y);
      ctx.rotate(layer.rotation*Math.PI/180);
      ctx.globalAlpha=layer.opacity/100;
      ctx.fillStyle=layer.color;
      ctx.font='800 '+layer.size+'px Arial, sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(this.layerLabel(layer),0,0,270);
      ctx.restore();
    }
    const editableDesign=JSON.stringify(this.snapshot());
    canvas.toBlob(blob=>{
      if(!blob){this.error=appTranslate('Não foi possível criar o PNG.');return;}
      this.generated.emit({file:new File([blob],'emblema-jynlo.png',{type:'image/png'}),
        design:editableDesign});
    },'image/png');
  }
}
