import { StickerResults } from '../shared/story-stickers/story-stickers';

export interface HighlightSummary { id: number; title: string; coverUrl: string | null; coverVideo: boolean; count: number; }
export interface HighlightDetail { id: number; title: string; ownerUsername: string; canEdit: boolean; stories: SocialStory[]; }
import { appTranslate } from '../i18n/i18n.service';
import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environment/environment';
import { SocialStory } from '../pages/model/social-story';

export interface StoryAudience {
  viewCount:number;
  viewers:Array<{username:string;displayName:string;avatarUrl:string|null;viewedAt:string}>;
}

@Injectable({ providedIn: 'root' })
export class SocialStoriesService {
  private readonly url = environment.apiUrl + '/api/stories';
  constructor(private readonly http: HttpClient) {}

  feed(): Observable<SocialStory[]> {
    return this.http.get<SocialStory[]>(this.url);
  }

  profile(username: string): Observable<SocialStory[]> {
    return this.http.get<SocialStory[]>(this.url+'/profile/'+encodeURIComponent(username));
  }

  mine(): Observable<SocialStory[]> {
    return this.http.get<SocialStory[]>(this.url + '/mine');
  }

  get(id: number): Observable<SocialStory> {
    return this.http.get<SocialStory>(this.url + '/' + id);
  }

  publish(file: File, caption: string, communityId: number | null, options?: {
    textPosition: 'top' | 'center' | 'bottom';
    textScale: 'small' | 'medium' | 'large';
    textStyle: 'plain' | 'pill';
    textColor?: 'white' | 'black' | 'yellow' | 'mint' | 'pink' | 'blue';
    textBackground?: 'dark' | 'light' | 'none';
    textFont?: 'modern' | 'classic' | 'mono';
    textX?: number;
    textY?: number;
    textRotation?: number;
    textZoom?: number;
    altText?: string;
    showTime?: boolean;
    locationLabel?: string;
    taggedUsernames?: string;
    stickers?: unknown[];
  }, teamId?: number | null): Observable<SocialStory> {
    const body = new FormData();
    body.append('caption', caption.trim());
    body.append(file.type.startsWith('video/') ? 'video' : 'image', file);
    if (communityId !== null && teamId != null) throw new Error(appTranslate('Uma Story só pode pertencer a uma entidade.'));
    if (communityId !== null) body.append('communityId', String(communityId));
    if (teamId != null) body.append('teamId', String(teamId));
    if (options) {
      body.append('textPosition', options.textPosition);
      body.append('textScale', options.textScale);
      body.append('textStyle', options.textStyle);
      body.append('textColor', options.textColor || 'white');
      body.append('textBackground', options.textBackground || 'dark');
      body.append('textFont', options.textFont || 'modern');
      if (options.textX !== undefined) body.append('textX', String(options.textX));
      if (options.textY !== undefined) body.append('textY', String(options.textY));
      if (options.textRotation !== undefined) body.append('textRotation', String(options.textRotation));
      if (options.textZoom !== undefined) body.append('textZoom', String(options.textZoom));
      if (options.altText) body.append('altText', options.altText.trim());
      body.append('showTime', String(!!options.showTime));
      if (options.locationLabel?.trim()) body.append('locationLabel', options.locationLabel.trim());
      if (options.taggedUsernames?.trim()) body.append('taggedUsernames', options.taggedUsernames.trim());
      if (options.stickers?.length) body.append('stickers', JSON.stringify(options.stickers.slice(0, 8)));
    }
    return this.http.post<SocialStory>(this.url, body);
  }

  /** Only called after media is rendered, not when the list is loaded. */
  recordView(id: number): Observable<void> {
    return this.http.post<void>(this.url + '/' + id + '/views', null);
  }

  /** The server authorizes this information for the Story author only. */
  audience(id: number): Observable<StoryAudience> {
    return this.http.get<StoryAudience>(this.url + '/' + id + '/audience');
  }

  delete(id: number): Observable<void> {
    return this.http.delete<void>(this.url + '/' + id);
  }

  stickerResults(storyId: number): Observable<StickerResults> {
    return this.http.get<StickerResults>(this.storyUrl(storyId) + '/stickers/results');
  }
  vote(storyId: number, index: number, option: number): Observable<StickerResults> {
    return this.http.post<StickerResults>(this.storyUrl(storyId) + '/stickers/' + index + '/vote', { option });
  }
  answer(storyId: number, index: number, text: string): Observable<StickerResults> {
    return this.http.post<StickerResults>(this.storyUrl(storyId) + '/stickers/' + index + '/answer', { text });
  }
  private storyUrl(storyId: number): string {
    if (!Number.isSafeInteger(storyId) || storyId <= 0) throw new Error('Story inválida');
    return environment.apiUrl + '/api/stories/' + storyId;
  }

  profileHighlights(username: string): Observable<HighlightSummary[]> {
    return this.http.get<HighlightSummary[]>(this.url + '/highlights/profile/' + encodeURIComponent(username));
  }
  highlight(id: number): Observable<HighlightDetail> {
    return this.http.get<HighlightDetail>(this.url + '/highlights/' + id);
  }
  addToHighlight(storyId: number, highlightId: number | null, title: string | null): Observable<HighlightSummary> {
    return this.http.post<HighlightSummary>(this.url + '/highlights', { storyId, highlightId, title });
  }
  removeFromHighlight(highlightId: number, storyId: number): Observable<void> {
    return this.http.delete<void>(this.url + '/highlights/' + highlightId + '/stories/' + storyId);
  }
  deleteHighlight(highlightId: number): Observable<void> {
    return this.http.delete<void>(this.url + '/highlights/' + highlightId);
  }
}
