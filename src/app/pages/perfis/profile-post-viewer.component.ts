import { environment } from 'src/environment/environment';
import { sharePostUrl } from '../../shared/share-card-url';
import { TranslatePipe } from '../../i18n/translate.pipe';
import { appTranslate } from '../../i18n/i18n.service';
import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, EventEmitter, HostListener, Input, OnChanges, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ProtectedMediaDirective } from '../../shared/protected-media.directive';
import { JyIconComponent } from '../../shared/jy-icon/jy-icon.component';
import { catchError, finalize, of, timeout } from 'rxjs';
import { FeedItem, SocialComment } from '../model/feed-item';
import { SocialFeedService } from '../../services/social-feed.service';
import { threadComments } from '../../shared/comment-threads';
import { injectAppDialog } from '../../shared/app-dialog/app-dialog.service';

/** Full-sized profile publication. One dialog for photographs, videos and albums. */
@Component({
  changeDetection: ChangeDetectionStrategy.Eager,
selector: 'app-profile-post-viewer',
  standalone: true,
  imports: [TranslatePipe, CommonModule, FormsModule, RouterModule, ProtectedMediaDirective, JyIconComponent],
  template: `
    <div class="post-viewer-backdrop" (click)="closed.emit()">
      <section class="post-viewer" role="dialog" aria-modal="true"
        aria-label="Publicação de {{post.authorDisplayName}}" (click)="$event.stopPropagation()">
        <button type="button" class="post-viewer-close" (click)="closed.emit()" [attr.aria-label]="'Fechar' | t">×</button>
        <div class="post-viewer-media" (touchstart)="beginSwipe($event)" (touchend)="endSwipe($event)">
          @if (media.length) {
            @for (asset of media; track asset.url; let i=$index) {
              @if (i === index) {
                @if (asset.mimeType.startsWith('video/')) {
                  <video [jynloProtectedSrc]="asset.url" controls playsinline preload="metadata" [attr.aria-label]="'Vídeo da publicação' | t"></video>
                } @else {
                  <img class="post-viewer-zoomable" [jynloProtectedSrc]="asset.url" [alt]="('Fotografia {{v}} de {{length}}' | t:{v: (i+1), length: media.length})"
                    (click)="zoomed = true">
                  <button type="button" class="post-viewer-zoom" (click)="zoomed = true" [attr.aria-label]="'Ampliar fotografia' | t" [title]="'Ampliar fotografia' | t">
                    <jy-icon name="ion:search-outline" [size]="18"></jy-icon></button>
                }
              }
            }
            @if (media.length>1) {
              <button type="button" class="post-viewer-prev" (click)="change(-1)" [attr.aria-label]="'Anterior' | t">‹</button>
              <button type="button" class="post-viewer-next" (click)="change(1)" [attr.aria-label]="'Seguinte' | t">›</button>
              <span class="post-viewer-count">{{index+1}} / {{media.length}}</span>
            }
            @if (zoomed && media[index]; as asset) {
              <div class="post-viewer-full" role="dialog" aria-modal="true" [attr.aria-label]="'Fotografia ampliada' | t" (click)="zoomed = false; $event.stopPropagation()">
                <button type="button" class="post-viewer-full-close" (click)="zoomed = false; $event.stopPropagation()" [attr.aria-label]="'Fechar' | t">×</button>
                @if (asset.mimeType.startsWith('video/')) {
                  <video [jynloProtectedSrc]="asset.url" controls playsinline (click)="$event.stopPropagation()"></video>
                } @else {
                  <img [jynloProtectedSrc]="asset.url" [alt]="('Fotografia {{v}} de {{length}}' | t:{v: (index+1), length: media.length})" (click)="$event.stopPropagation()">
                }
                @if (media.length>1) {
                  <button type="button" class="post-viewer-full-prev" (click)="change(-1); $event.stopPropagation()" [attr.aria-label]="'Anterior' | t">‹</button>
                  <button type="button" class="post-viewer-full-next" (click)="change(1); $event.stopPropagation()" [attr.aria-label]="'Seguinte' | t">›</button>
                  <span class="post-viewer-full-count">{{index+1}} / {{media.length}}</span>
                }
              </div>
            }
          } @else {
            <p class="post-viewer-empty">{{ 'Publicação de texto' | t }}</p>
          }
        </div>
        <aside class="post-viewer-details">
          <header>
            <a [routerLink]="['/menu/profiles',post.authorUsername]" (click)="closed.emit()">
              <strong>{{post.authorDisplayName}}</strong><small>&#64;{{post.authorUsername}}</small>
            </a>
            <time>{{post.createdAt | date:('dd/MM/yyyy HH:mm' | t)}}</time>
          </header>
          @if(post.content){<p class="post-viewer-caption">{{post.content}}</p>}
          @if(post.location){<a class="post-viewer-place" [href]="'https://www.google.com/maps/search/?api=1&query=' + encode(post.location)"
            target="_blank" rel="noopener noreferrer">📍 {{post.location}}</a>}
          <div class="post-viewer-actions">
            <button type="button" [disabled]="busy" [attr.aria-pressed]="post.likedByMe"
              (click)="toggleLike()">{{ (post.likedByMe?'♥':'♡') + ' ' + ('{{likeCount}} gostos' | t:{likeCount: post.likeCount}) }}</button>
            <span>{{ '◯ {{commentCount}} comentários' | t:{commentCount: (post.commentCount)} }}</span>
            <button type="button" (click)="copyLink()">{{ 'Partilhar' | t }}</button>
          </div>
          @if(shareMessage){<small role="status">{{shareMessage}}</small>}
          <div class="post-viewer-comments">
            @if(loading){<p>{{ 'A carregar comentários…' | t }}</p>}
            @if(error){<p role="alert">{{error}}</p>}
            @for(comment of threaded;track comment.id){
              <div class="post-viewer-comment" [class.post-viewer-comment--reply]="comment.isReply">
                <a [routerLink]="['/menu/profiles',comment.authorUsername]" (click)="closed.emit()">
                  <strong>{{comment.authorDisplayName}}</strong>
                </a>
                @if (editingCommentId === comment.id) {
                  <div class="post-comment-edit">
                    <textarea [(ngModel)]="commentEditDraft" maxlength="500" rows="2"
                      [disabled]="busyComment === comment.id" [attr.aria-label]="'Editar comentário' | t"></textarea>
                    <div class="post-comment-edit-actions">
                      <button type="button" (click)="saveCommentEdit(comment)"
                        [disabled]="busyComment === comment.id || !commentEditDraft.trim()">{{ 'Guardar' | t }}</button>
                      <button type="button" (click)="cancelCommentEdit()" [disabled]="busyComment === comment.id">{{ 'Cancelar' | t }}</button>
                    </div>
                  </div>
                } @else {
                  <p>@if (comment.isReply && comment.replyToUsername) {<span class="post-viewer-reply-to">@{{ comment.replyToUsername }}</span> }{{comment.content}}</p>
                }
                <button type="button" [disabled]="busyComment===comment.id"
                  (click)="toggleCommentLike(comment)" [attr.aria-pressed]="!!comment.likedByMe">
                  {{comment.likedByMe?'♥':'♡'}} {{comment.likeCount||0}}
                </button>
                @if (comment.authorUsername.toLowerCase() === viewerUsername.toLowerCase()
                     && editingCommentId !== comment.id) {
                  <button type="button" (click)="startCommentEdit(comment)">{{ 'Editar' | t }}</button>
                }
                <button type="button" data-test="viewer-comment-reply" (click)="startReply(comment)">{{ 'Responder' | t }}</button>
                @if (comment.authorUsername.toLowerCase() !== viewerUsername.toLowerCase()) {
                  @if (reportedCommentIds.has(comment.id)) {
                    <small>{{ 'Denunciado' | t }}</small>
                  } @else {
                    <button type="button" data-test="viewer-comment-report" [disabled]="reportingCommentId === comment.id"
                      (click)="reportComment(comment)">{{ 'Denunciar' | t }}</button>
                  }
                }
                @if(comment.editedAt){<small>{{ 'Editado' | t }}</small>}
              </div>
            }
          </div>
          @if (replyTo) {
            <div class="post-viewer-replying" data-test="viewer-replying">
              <span>{{ 'A responder a @{{v}}' | t:{ v: replyTo.username } }}</span>
              <button type="button" (click)="replyTo = null" [attr.aria-label]="'Cancelar resposta' | t">×</button>
            </div>
          }
          <form class="post-viewer-comment-form" (submit)="submitComment();$event.preventDefault()">
            <input [(ngModel)]="draft" name="comment" [placeholder]="'Escrever um comentário…' | t" maxlength="500"
              [attr.aria-label]="'Escrever comentário' | t" [disabled]="sending">
            <button type="submit" [disabled]="sending||!draft.trim()">{{ 'Publicar' | t }}</button>
          </form>
        </aside>
      </section>
    </div>
  `,
  styles: [`
    .post-viewer-backdrop{position:fixed;inset:0;z-index:2200;background:#000d;
      backdrop-filter:blur(8px);display:grid;place-items:center;padding:20px}
    .post-viewer{position:relative;display:grid;grid-template-columns:minmax(0,1.4fr) minmax(280px,.75fr);
      width:min(1120px,100%);height:min(760px,92dvh);background:#081e2a;
      border:1px solid #285c65;border-radius:16px;overflow:hidden;color:#eefbfc}
    .post-viewer-close{position:absolute;top:10px;right:12px;z-index:3;background:transparent;
      border:0;color:white;font-size:30px;cursor:pointer}
    .post-viewer-media{position:relative;display:grid;place-items:center;min-height:0;
      background:#020d14;overflow:hidden}
    .post-viewer-media img,.post-viewer-media video{width:100%;height:100%;
      object-fit:contain;min-height:0;max-width:100%;max-height:100%}
    .post-viewer-prev,.post-viewer-next{position:absolute;top:50%;transform:translateY(-50%);
      border:0;border-radius:50%;background:#071b29d9;color:#fff;width:40px;height:40px;
      cursor:pointer;font-size:32px}
    .post-viewer-prev{left:14px}.post-viewer-next{right:14px}
    .post-viewer-zoomable{cursor:zoom-in}
    .post-viewer-zoom{position:absolute;top:12px;left:12px;width:38px;height:38px;border-radius:50%;border:0;display:grid;place-items:center;
      background:#061622cc;color:#fff;cursor:pointer}
    .post-viewer-zoom:hover{background:#0d3340}
    .post-viewer-full{position:fixed;inset:0;z-index:2300;display:grid;place-items:center;padding:56px 16px 24px;background:rgba(2,10,16,.94);cursor:zoom-out}
    .post-viewer-full img,.post-viewer-full video{max-width:calc(100vw - 32px);max-height:calc(100vh - 80px);width:auto;height:auto;object-fit:contain;cursor:default}
    .post-viewer-full-close{position:absolute;top:14px;right:14px;width:42px;height:42px;border-radius:50%;border:1px solid #ffffff40;background:#0d2c3ce6;color:#fff;font-size:1.5rem;cursor:pointer}
    .post-viewer-full-prev,.post-viewer-full-next{position:absolute;top:50%;transform:translateY(-50%);width:48px;height:48px;border-radius:50%;border:0;background:#0d2c3ce6;color:#fff;font-size:2rem;cursor:pointer}
    .post-viewer-full-prev{left:16px}.post-viewer-full-next{right:16px}
    .post-viewer-full-count{position:absolute;bottom:16px;left:50%;transform:translateX(-50%);background:#061622ca;color:#fff;border-radius:18px;padding:4px 12px}
    .post-viewer-count{position:absolute;bottom:14px;background:#061622ca;border-radius:18px;padding:4px 12px}
    .post-viewer-details{display:flex;flex-direction:column;min-height:0;padding:22px 20px 14px;gap:12px}
    .post-viewer-details header{display:flex;justify-content:space-between;gap:10px;padding-right:25px}
    .post-viewer-details header a{display:grid;gap:2px;text-decoration:none;color:#f5ffff}
    .post-viewer-details header small,.post-viewer-details time{font-size:12px;color:#97b9c4}
    .post-viewer-caption{white-space:pre-wrap;overflow-wrap:anywhere;margin:0;line-height:1.5}
    .post-viewer-place{color:#9bebdb;text-decoration:none}
    .post-viewer-actions{display:flex;gap:10px;flex-wrap:wrap;align-items:center;
      border-block:1px solid #ffffff24;padding:12px 0;font-size:13px}
    .post-viewer-actions button,.post-viewer-comment button,.post-viewer-comment-form button{
      background:#123e4a;color:#eafffb;border:1px solid #397c7d;border-radius:9px;
      padding:7px 10px;cursor:pointer}
    .post-viewer-comments{flex:1;min-height:0;overflow-y:auto;display:grid;align-content:start;gap:14px}
    .post-viewer-comment{border-bottom:1px solid #ffffff16;padding-bottom:10px}
    .post-viewer-comment--reply{margin-left:28px}
    .post-viewer-reply-to{color:#3ddbc4;font-weight:700}
    .post-viewer-replying{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px;opacity:.85;padding:2px}
    .post-viewer-replying button{background:none;border:0;color:inherit;font-size:18px;cursor:pointer}
    .post-viewer-comment a{color:white;text-decoration:none}
    .post-viewer-comment p{margin:5px 0;overflow-wrap:anywhere}
    .post-viewer-comment button{font-size:12px;padding:3px 8px}
    .post-viewer-comment small{margin-left:8px;color:#a0bec5}
    .post-comment-edit{display:grid;gap:8px;margin:8px 0}
    .post-comment-edit textarea{width:100%;box-sizing:border-box;min-height:68px;resize:vertical;
      border-radius:8px;border:1px solid #477780;background:#0c303c;color:white;padding:9px}
    .post-comment-edit-actions{display:flex;gap:8px;align-items:center}
    .post-comment-edit-actions button:disabled{opacity:.5;cursor:not-allowed}
    .post-viewer-comment-form{display:flex;gap:8px}
    .post-viewer-comment-form input{flex:1;min-width:0;border:1px solid #477780;
      background:#0c303c;border-radius:8px;padding:10px;color:white}
    @media(max-width:720px){
      .post-viewer-backdrop{padding:0}
      .post-viewer{height:100dvh;width:100%;border-radius:0;display:flex;flex-direction:column}
      .post-viewer-media{height:53dvh;flex-shrink:0}
      .post-viewer-details{flex:1;padding:14px;overflow:hidden}
      .post-viewer-close{background:#051723a0;border-radius:50%}
    }
  `]
})
export class ProfilePostViewerComponent implements OnChanges {
  @Input({required:true}) post!:FeedItem;
  @Input() viewerUsername='';
  @Output() closed=new EventEmitter<void>();
  private readonly feed=inject(SocialFeedService);
  index=0;
  zoomed=false;
  private swipeStartX:number|null=null;
  @HostListener('document:keydown.escape')
  onEscape():void {if(this.zoomed){this.zoomed=false;return;}this.closed.emit();}
  @HostListener('document:keydown.arrowright')
  onArrowRight():void {this.change(1);}
  @HostListener('document:keydown.arrowleft')
  onArrowLeft():void {this.change(-1);}
  beginSwipe(event:TouchEvent):void {this.swipeStartX=event.changedTouches[0]?.clientX??null;}
  endSwipe(event:TouchEvent):void {
    if(this.swipeStartX==null)return;
    const dx=(event.changedTouches[0]?.clientX??this.swipeStartX)-this.swipeStartX;
    if(Math.abs(dx)>48)this.change(dx<0?1:-1);
    this.swipeStartX=null;
  }
  comments:SocialComment[]=[];
  private readonly appDialog=injectAppDialog();
  replyTo:{id:number;username:string}|null=null;
  reportingCommentId:number|null=null;
  readonly reportedCommentIds=new Set<number>();
  get threaded(){return threadComments(this.comments);}
  draft='';
  loading=false;
  error='';
  busy=false;
  sending=false;
  busyComment:number|null=null;
  editingCommentId:number|null=null;
  commentEditDraft='';
  shareMessage='';
  get media():{url:string;mimeType:string}[]{
    return [
      ...(this.post.imageUrl?[{url:this.post.imageUrl,mimeType:'image/jpeg'}]:[]),
      ...(this.post.videoUrl?[{url:this.post.videoUrl,mimeType:'video/mp4'}]:[]),
      ...(this.post.extraMedia||[])
    ];
  }
  ngOnChanges():void{this.replyTo=null;this.index=0;this.zoomed=false;this.editingCommentId=null;this.commentEditDraft='';this.loadComments();}
  change(step:number):void{if(this.media.length)this.index=(this.index+step+this.media.length)%this.media.length;}
  encode(value:string):string{return encodeURIComponent(value);}
  loadComments():void{
    if(this.post.postId==null)return;
    this.loading=true;this.error='';
    this.feed.comments(this.post.postId).pipe(timeout(12000),
      finalize(()=>this.loading=false)).subscribe({
      next:comments=>this.comments=comments,
      error:()=>this.error=appTranslate('Não foi possível carregar os comentários.')
    });
  }
  toggleLike():void{
    if(this.busy||this.post.postId==null)return;
    this.busy=true;
    const request=this.post.likedByMe?this.feed.unlikePost(this.post.postId):this.feed.likePost(this.post.postId);
    request.pipe(timeout(10000),finalize(()=>this.busy=false)).subscribe({
      next:status=>{this.post.likedByMe=status.likedByMe;this.post.likeCount=status.likeCount;},
      error:()=>this.error=appTranslate('Não foi possível atualizar o gosto.')
    });
  }
  toggleCommentLike(comment:SocialComment):void{
    if(this.busyComment!=null||this.post.postId==null)return;
    this.busyComment=comment.id;
    const request=comment.likedByMe?this.feed.unlikeComment(this.post.postId,comment.id):
      this.feed.likeComment(this.post.postId,comment.id);
    request.pipe(timeout(10000),finalize(()=>this.busyComment=null)).subscribe({
      next:result=>{comment.likedByMe=result.likedByMe;comment.likeCount=result.likeCount;},
      error:()=>this.error=appTranslate('Não foi possível atualizar o gosto.')
    });
  }
  startCommentEdit(comment:SocialComment):void {
    if (comment.authorUsername.toLowerCase()!==this.viewerUsername.toLowerCase())return;
    this.editingCommentId=comment.id;
    this.commentEditDraft=comment.content;
  }
  cancelCommentEdit():void {
    if(this.busyComment===this.editingCommentId)return;
    this.editingCommentId=null;this.commentEditDraft='';
  }
  saveCommentEdit(comment:SocialComment):void {
    if(this.post.postId==null||this.busyComment!=null||this.editingCommentId!==comment.id
      ||comment.authorUsername.toLowerCase()!==this.viewerUsername.toLowerCase())return;
    const content=this.commentEditDraft.trim();
    if(!content||content.length>500){this.error=appTranslate('O comentário deve ter entre 1 e 500 caracteres.');return;}
    if(content===comment.content){this.cancelCommentEdit();return;}
    this.busyComment=comment.id;
    this.feed.editComment(this.post.postId,comment.id,content).pipe(timeout(10000),
      finalize(()=>this.busyComment=null)).subscribe({
      next:updated=>{Object.assign(comment,updated);this.editingCommentId=null;this.commentEditDraft='';},
      error:()=>this.error=appTranslate('Não foi possível guardar o comentário.')
    });
  }
  submitComment():void{
    const text=this.draft.trim();
    if(!text||this.post.postId==null||this.sending)return;
    this.sending=true;
    const parentId=this.replyTo?.id??null;
    this.feed.addComment(this.post.postId,text,parentId).pipe(timeout(10000),
      finalize(()=>this.sending=false)).subscribe({
      next:result=>{this.comments.push(result);this.post.commentCount++;this.draft='';this.replyTo=null;},
      error:()=>this.error=appTranslate('Não foi possível publicar o comentário.')
    });
  }
  startReply(comment:SocialComment):void{
    this.replyTo={id:comment.id,username:comment.authorUsername};
  }
  reportComment(comment:SocialComment):void{
    if(this.post.postId==null||this.reportingCommentId!==null||this.reportedCommentIds.has(comment.id)
      ||comment.authorUsername.toLowerCase()===this.viewerUsername.toLowerCase())return;
    const postId=this.post.postId;
    void this.appDialog.prompt(appTranslate('feed.reportCommentReasonPrompt'),{confirmLabel:'Denunciar',maxLength:1000,placeholder:appTranslate('Explica o que se passa')}).then(reason=>{
      if(!reason)return;
      this.reportingCommentId=comment.id;
      this.feed.reportComment(postId,comment.id,reason.slice(0,1000)).pipe(timeout(10000),
        finalize(()=>this.reportingCommentId=null)).subscribe({
        next:()=>this.reportedCommentIds.add(comment.id),
        error:()=>this.error=appTranslate('feedback.feed.commentReportError')
      });
    });
  }
  async copyLink():Promise<void>{
    if(this.post.postId==null)return;
    // The share page gives WhatsApp the post's own picture and text, then opens the site.
    const link=sharePostUrl(this.post.postId, environment.apiUrl);
    try {
      if(navigator.share)await navigator.share({url:link,title:appTranslate('Publicação na Jynlo')});
      else {await navigator.clipboard.writeText(link);this.shareMessage='Link copiado';}
    } catch {this.shareMessage=appTranslate('Não foi possível partilhar o link.');}
  }
}
