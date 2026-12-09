import { readSharedPostId, sharePostMessage } from './post-save-share.component';

describe('sharePostMessage', () => {
  it('links the post itself so it opens directly', () => {
    const text = sharePostMessage({ postId: 42, authorUsername: 'TMF14', authorDisplayName: 'Miguel', content: 'Jogo' } as never);
    expect(text).toBe('Miguel: «Jogo»\nhttps://jynlosports.com/posts/42');
    expect(readSharedPostId(text)).toBe(42);
    expect(readSharedPostId('https://jynlosports.com/posts/42x')).toBeNull();
    expect(readSharedPostId('sem link')).toBeNull();
  });
  it('without a post id falls back to a profile link', () => {
    const text = sharePostMessage({ authorUsername: 'TMF14', authorDisplayName: 'Miguel', content: '  Grande   jogo hoje ' } as never);
    expect(text).toBe('Miguel: «Grande jogo hoje»\nhttps://jynlosports.com/menu/profiles/TMF14');
  });
  it('shortens long posts and handles posts without text', () => {
    expect(sharePostMessage({ authorUsername: 'a', authorDisplayName: '', content: 'x'.repeat(200) } as never)).toContain('…');
    expect(sharePostMessage({ authorUsername: 'a', authorDisplayName: '', content: '' } as never)).toContain('@a publicou na Jynlo');
  });
});
