/**
 * Orders comments as threads: each top-level comment followed by its replies
 * (oldest first). A reply whose parent is gone is shown as a top-level comment.
 */
export function threadComments<C extends { id: number; parentId?: number | null }>(comments: C[]): (C & { isReply: boolean })[] {
  const list = Array.isArray(comments) ? comments : [];
  const ids = new Set(list.map(c => c?.id));
  const replies = new Map<number, C[]>();
  const tops: C[] = [];
  for (const c of list) {
    if (!c) continue;
    const parent = Number.isSafeInteger(c.parentId) && (c.parentId as number) > 0 && ids.has(c.parentId as number) ? c.parentId as number : null;
    if (parent === null) tops.push(c);
    else replies.set(parent, [...(replies.get(parent) || []), c]);
  }
  const out: (C & { isReply: boolean })[] = [];
  for (const top of tops) {
    out.push({ ...top, isReply: false });
    for (const r of replies.get(top.id) || []) out.push({ ...r, isReply: true });
  }
  return out;
}
