import { sharePostMessage } from './post-save-share.component';

describe('sharePostMessage', () => {
  it('sends who posted, a short excerpt and a profile link', () => {
    const text = sharePostMessage({ authorUsername: 'TMF14', authorDisplayName: 'Miguel', content: '  Grande   jogo hoje ' } as never);
    expect(text).toBe('Miguel: «Grande jogo hoje»\nhttps://jynlosports.com/menu/profiles/TMF14');
  });
  it('shortens long posts and handles posts without text', () => {
    expect(sharePostMessage({ authorUsername: 'a', authorDisplayName: '', content: 'x'.repeat(200) } as never)).toContain('…');
    expect(sharePostMessage({ authorUsername: 'a', authorDisplayName: '', content: '' } as never)).toContain('@a publicou na Jynlo');
  });
});
