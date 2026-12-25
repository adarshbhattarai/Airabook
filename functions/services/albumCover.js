/**
 * Decides whether an album's old cover file may be deleted. An album's first photo becomes its cover by itself, so
 * the old cover is often a photo the album still shows. When in doubt the file is kept: a leftover cover costs a
 * little space, a deleted photo cannot be brought back.
 */

/** The Storage path in a file link, or null when the link has another form. */
function storagePathOf(url) {
  if (typeof url !== "string") return null;
  const match = url.match(/\/o\/([^?#]+)/) || url.match(/^https:\/\/storage\.googleapis\.com\/[^/]+\/([^?#]+)/);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}

/** True when `path` is, or may be, one of the album's photos or videos. */
function mayBeAlbumMedia(album, path) {
  return [...(album?.images || []), ...(album?.videos || [])].some((item) => {
    const itemPath = item?.storagePath || storagePathOf(typeof item === "string" ? item : item?.url);
    return !itemPath || itemPath === path;
  });
}

/**
 * The path of an old cover that nothing uses any more, or null to keep the file. Only covers people uploaded as
 * covers qualify, inside the album owner's own cover folders. `album` is the album after the change, and
 * `otherLinks` are links to covers elsewhere, such as the book's and the published page's.
 */
function unusedCoverPath({ oldCover, albumId, album, otherLinks = [] }) {
  const path = storagePathOf(oldCover);
  const ownerId = album?.accessPermission?.ownerId;
  if (!path || !ownerId || !albumId) return null;
  if (![`${ownerId}/covers/`, `${ownerId}/albums/${albumId}/`].some((folder) => path.startsWith(folder))) return null;
  if ([album.coverImage, ...otherLinks].some((link) => link && (link === oldCover || storagePathOf(link) === path))) return null;
  return mayBeAlbumMedia(album, path) ? null : path;
}

module.exports = { storagePathOf, unusedCoverPath };
