import { threadComments } from './comment-threads';

describe('threadComments', () => {
  it('puts replies right under their comment and keeps orphans visible', () => {
    const out = threadComments([{ id: 1 }, { id: 2 }, { id: 3, parentId: 1 }, { id: 4, parentId: 9 }, { id: 5, parentId: 1 }]);
    expect(out.map(c => [c.id, c.isReply])).toEqual([[1, false], [3, true], [5, true], [2, false], [4, false]]);
  });
});
