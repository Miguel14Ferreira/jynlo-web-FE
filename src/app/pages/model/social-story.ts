export interface SocialStory {
  id: number;
  authorUsername: string;
  displayName: string;
  avatarUrl: string | null;
  communityId: number | null;
  communityName: string | null;
  communityPhotoUrl: string | null;
  teamId?: number | null;
  teamName?: string | null;
  teamLogoUrl?: string | null;
  caption: string | null;
  mediaUrl: string;
  video: boolean;
  createdAt: string;
  expiresAt: string;
  canDelete: boolean;
  textPosition?: 'top' | 'center' | 'bottom' | null;
  textX?: number | null;
  textY?: number | null;
  textRotation?: number | null;
  textZoom?: number | null;
  textScale?: 'small' | 'medium' | 'large' | null;
  textStyle?: 'plain' | 'pill' | null;
  textColor?: 'white' | 'black' | 'yellow' | 'mint' | 'pink' | 'blue' | null;
  textBackground?: 'dark' | 'light' | 'none' | null;
  textFont?: 'modern' | 'classic' | 'mono' | null;
  altText?: string | null;
  showTime?: boolean;
  locationLabel?: string | null;
  taggedUsernames?: string | null;
  /** JSON list of stickers (see shared/story-stickers). */
  stickers?: string | null;
}
