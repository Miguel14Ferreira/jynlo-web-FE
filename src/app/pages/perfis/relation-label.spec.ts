import { relationState } from './relation-label';

describe('relationState', () => {
  const s = (o: object) => ({ followedByMe: false, followsMe: false, followers: 0, following: 0, ...o });
  it('shows one state for every pair of people', () => {
    expect(relationState(s({}))).toBe('follow');
    expect(relationState(s({ privateProfile: true }))).toBe('askToFollow');
    expect(relationState(s({ followsMe: true }))).toBe('followBack');
    expect(relationState(s({ followedByMe: true }))).toBe('following');
    expect(relationState(s({ followedByMe: true, followsMe: true }))).toBe('friends');
    expect(relationState(s({ followedByMe: true }), true)).toBe('friends');
    expect(relationState(s({ requestPending: true }))).toBe('requested');
    expect(relationState(undefined)).toBe('follow');
  });
});
