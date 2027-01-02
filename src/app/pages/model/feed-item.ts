export type FeedItemType = 'POST' | 'SESSION_CREATED' | 'SESSION_ATTENDED';

export interface FeedItem {
  type: FeedItemType;
  postId: number | null;
  authorUsername: string;
  authorDisplayName: string;
  authorProfilePicUrl: string | null;
  content: string | null;
  location?: string | null;
  imageUrl: string | null;
  videoUrl?: string | null;
  extraMedia?: { url: string; mimeType: string }[];
  createdAt: string;
  sessionId: number | null;
  sport: string | null;
  city: string | null;
  gameDate: string | null;
  likeCount: number;
  likedByMe: boolean;
  hideLikers?: boolean;
  commentCount: number;
  /** «Participou num jogo» with a recorded result (public games only): the author's side first. */
  resultScoreFor?: number | null;
  resultScoreAgainst?: number | null;
  resultOutcome?: 'WIN' | 'DRAW' | 'LOSS' | null;
  resultMvp?: boolean;
}

export interface SocialComment {
  id: number;
  postId: number;
  authorUsername: string;
  authorDisplayName: string;
  authorProfilePicUrl: string | null;
  content: string;
  createdAt: string;
  editedAt?: string | null;
  likeCount?: number;
  likedByMe?: boolean;
  /** Thread (top-level comment) this reply belongs to; null for top-level. */
  parentId?: number | null;
  replyToUsername?: string | null;
}

export interface PostLikeStatus {
  likedByMe: boolean;
  likeCount: number;
}
