import { FollowStatus } from '../model/follow';

/**
 * One relationship button on a profile, the same on every profile (app and site):
 * following each other = friends, so a separate «Amigos» badge is not needed.
 */
export type RelationState = 'friends' | 'following' | 'requested' | 'followBack' | 'askToFollow' | 'follow';

export function relationState(status: FollowStatus | null | undefined, friends = false): RelationState {
  // The server's friendship check already means both follow each other.
  if (friends) return 'friends';
  if (status?.requestPending && !status.followedByMe) return 'requested';
  if (status?.followedByMe) return status.followsMe || friends ? 'friends' : 'following';
  if (status?.followsMe) return 'followBack';
  return status?.privateProfile ? 'askToFollow' : 'follow';
}

export const RELATION_LABEL: Record<RelationState, string> = {
  friends: 'A seguir ✓',
  following: 'A seguir ✓',
  requested: 'Pedido enviado ✓',
  followBack: 'Seguir de volta',
  askToFollow: 'Pedir para seguir',
  follow: 'Seguir',
};
