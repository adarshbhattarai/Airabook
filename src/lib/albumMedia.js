/**
 * An album's photos, then its videos, in the order the grid and the preview show them. Older entries are plain
 * links. `key` identifies an entry wherever it sits in the list, also when the same link was added twice.
 */
export const albumMedia = (album, resolveUrl = (url) => url) => {
  const seen = new Map();
  const entries = (items, type) => (items || []).map((item) => {
    const url = typeof item === 'string' ? item : item?.url;
    return { url: resolveUrl(url), storagePath: (typeof item === 'string' ? null : item?.storagePath) || null, type };
  }).filter((item) => item.url).map((item) => {
    const id = `${type}:${item.storagePath || item.url}`;
    const count = seen.get(id) || 0;
    seen.set(id, count + 1);
    return { ...item, key: count ? `${id}#${count}` : id };
  });
  return [...entries(album?.images, 'image'), ...entries(album?.videos, 'video')];
};

export const mediaCountLabel = (count) => {
  if (!count) return 'No media yet';
  return `${count} ${count === 1 ? 'item' : 'items'}`;
};
