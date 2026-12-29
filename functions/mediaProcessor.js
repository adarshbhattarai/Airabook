const { onObjectFinalized, onObjectDeleted } = require("firebase-functions/v2/storage");
const admin = require("firebase-admin");
const FieldValue = require("firebase-admin/firestore").FieldValue;
const { addStorageUsage } = require("./utils/limits");
const { deleteMediaInternal } = require("./utils/deleteMediaInternal");
const { onRenderRemoved, onRenderSaved } = require("./services/renderStorage");

const isEmulator = process.env.FUNCTIONS_EMULATOR === "true" || process.env.FIRESTORE_EMULATOR_HOST;

// Project and bucket identifiers for trigger configuration
const PROJECT_ID = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || "airabook-dev";
const STORAGE_BUCKET =
  isEmulator ? "demo-project.appspot.com" : process.env.FIREBASE_STORAGE_BUCKET || `${PROJECT_ID}.firebasestorage.app`;


// Ensure Firebase Admin is initialized (may be initialized by index.js)
if (!admin.apps.length) {
  try {
    admin.initializeApp({
      storageBucket: STORAGE_BUCKET,
    });
    console.log(`🔥 Firebase Admin initialized in mediaProcessor.js for project: ${PROJECT_ID}`);
  } catch (error) {
    // Admin might already be initialized, ignore error
    console.warn("⚠️ Admin initialization skipped in mediaProcessor.js:", error?.message || "Unknown error");
  }
}

// Get default Firestore instance
const db = admin.firestore();

/**
 * Parse Storage path to extract metadata
 * Expected format: {userId}/{bookId}/{chapterId}/{pageId}/media/{type}/{filename}
 * Example: "user123/book456/chapter789/page012/media/image/1234567890_photo.jpg"
 */
function parseStoragePath(storagePath) {
  const parts = storagePath.split('/');

  if (parts.length < 6) {
    throw new Error(`Invalid storage path format: ${storagePath}`);
  }

  const userId = parts[0];
  const bookId = parts[1];
  const chapterId = parts[2];
  const pageId = parts[3];

  if (parts[4] !== 'media') {
    throw new Error(`Expected 'media' in path, got: ${parts[4]}`);
  }

  const type = parts[5]; // 'image' or 'video'
  const filename = parts.slice(6).join('/'); // Handle filenames with paths

  return {
    userId,
    bookId,
    chapterId,
    pageId,
    type,
    filename,
  };
}

async function resolveStorageBillingUserId(bookId, fallbackUserId) {
  if (!bookId) return fallbackUserId;
  try {
    const bookSnap = await db.collection('books').doc(bookId).get();
    if (!bookSnap.exists) return fallbackUserId;
    const bookData = bookSnap.data() || {};
    return bookData.ownerId || fallbackUserId;
  } catch (error) {
    console.warn(`⚠️ Failed to resolve billing owner for book ${bookId}:`, error?.message || error);
    return fallbackUserId;
  }
}

/**
 * Get or create album for a book
 */
async function getOrCreateAlbum(bookId, userId) {
  const albumRef = db.collection('albums').doc(bookId);
  const albumDoc = await albumRef.get();

  if (!albumDoc.exists) {
    // Get book data for album name
    const bookRef = db.collection('books').doc(bookId);
    const bookDoc = await bookRef.get();
    const bookData = bookDoc.exists ? bookDoc.data() : {};

    // Create album document
    await albumRef.set({
      name: bookData.babyName || bookData.title || 'Untitled Album',
      type: 'book',
      bookId: bookId,
      coverImage: null,
      images: [],
      videos: [],
      accessPermission: {
        ownerId: userId,
        accessType: 'private',
        sharedWith: [],
      },
      mediaCount: 0,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });
    console.log(`✅ Created album document: albums/${bookId}`);
    return { albumId: bookId, isNew: true };
  }

  return { albumId: bookId, isNew: false };
}

/**
 * Generate download URL for storage file
 * Handles both emulator and production environments
 */
async function getDownloadURL(bucket, storagePath, fileMetadata = {}) {
  // Check if running in emulator
  const isEmulator = process.env.FUNCTIONS_EMULATOR === 'true' ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||
    process.env.STORAGE_EMULATOR_HOST ||
    process.env.FIREBASE_STORAGE_EMULATOR_HOST;

  if (isEmulator) {
    // Generate emulator URL format: http://127.0.0.1:9199/v0/b/{bucket}/o/{encodedPath}?alt=media&token={token}
    // URL encode the storage path (keep slashes as %2F)
    const encodedPath = encodeURIComponent(storagePath);
    const token = require('crypto').randomUUID();
    const emulatorHost = process.env.FIREBASE_STORAGE_EMULATOR_HOST || '127.0.0.1:9199';
    const protocol = emulatorHost.startsWith('http') ? '' : 'http://';
    const downloadURL = `${protocol}${emulatorHost}/v0/b/${bucket}/o/${encodedPath}?alt=media&token=${token}`;
    console.log(`🔗 Generated emulator URL: ${downloadURL}`);
    return downloadURL;
  }

  // Check for download tokens in metadata (uploaded via Client SDK)
  const downloadTokens = fileMetadata?.metadata?.firebaseStorageDownloadTokens ||
    fileMetadata?.firebaseStorageDownloadTokens;

  if (downloadTokens) {
    const token = downloadTokens.split(',')[0]; // Use the first token
    const encodedPath = encodeURIComponent(storagePath);
    const downloadURL = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodedPath}?alt=media&token=${token}`;
    console.log(`🔗 Generated Firebase Storage URL using token`);
    return downloadURL;
  }

  // Production fallback: use signed URL
  try {
    const bucketObj = admin.storage().bucket(bucket);
    const file = bucketObj.file(storagePath);
    const [signedUrl] = await file.getSignedUrl({
      action: 'read',
      expires: '03-09-2491', // Far future expiration
    });
    console.log(`🔗 Generated signed URL for production (fallback)`);
    return signedUrl;
  } catch (error) {
    // Fallback: construct public URL
    console.log(`⚠️  Signed URL failed, using public URL: ${error.message}`);
    return `https://storage.googleapis.com/${bucket}/${storagePath}`;
  }
}

/**
 * Update album document with new media URL
 */
async function updateAlbumWithMedia(albumId, downloadURL, mediaType, storagePath, metadata = {}) {
  const albumRef = db.collection('albums').doc(albumId);
  const albumDoc = await albumRef.get();

  if (!albumDoc.exists) {
    throw new Error(`Album ${albumId} does not exist`);
  }

  const albumData = albumDoc.data();
  const updateData = {
    updatedAt: FieldValue.serverTimestamp(),
  };

  const currentImages = albumData.images || [];
  const currentVideos = albumData.videos || [];
  const targetArray = mediaType === 'image' ? currentImages : currentVideos;

  // Check if media already exists
  const existingIndex = targetArray.findIndex(item => {
    const itemPath = typeof item === 'string' ? null : item.storagePath;
    return itemPath === storagePath;
  });

  let mediaItem;
  let isNewItem = false;

  if (existingIndex >= 0) {
    // Existing item: Preserve usedIn
    const existingItem = targetArray[existingIndex];
    // Handle legacy string items (convert to object)
    const existingUsedIn = (typeof existingItem === 'object' && existingItem.usedIn) ? existingItem.usedIn : [];

    mediaItem = {
      url: downloadURL,
      storagePath: storagePath,
      name: metadata.originalName || storagePath.split('/').pop(),
      uploadedAt: (typeof existingItem === 'object' && existingItem.uploadedAt) ? existingItem.uploadedAt : new Date().toISOString(),
      usedIn: existingUsedIn
    };

    // Update the item in the array
    targetArray[existingIndex] = mediaItem;
    if (mediaType === 'image') {
      updateData.images = targetArray;
    } else {
      updateData.videos = targetArray;
    }
    console.log(`🔄 Updated existing media item: ${storagePath}, preserved ${existingUsedIn.length} usage refs`);
  } else {
    // New item: Initialize usedIn based on path
    isNewItem = true;
    const usedIn = [];

    // Parse path internally to get context
    try {
      const pathMetadata = parseStoragePath(storagePath);
      // Check if we have valid page context (not placeholders)
      if (pathMetadata.chapterId && pathMetadata.pageId &&
        pathMetadata.chapterId !== '_album_' && pathMetadata.chapterId !== 'general' &&
        pathMetadata.pageId !== '_album_' && pathMetadata.pageId !== 'general') {
        usedIn.push({
          bookId: pathMetadata.bookId,
          chapterId: pathMetadata.chapterId,
          pageId: pathMetadata.pageId
        });
        console.log(`✨ New media from page upload - added usage ref: ${pathMetadata.chapterId}/${pathMetadata.pageId}`);
      } else {
        console.log(`✨ New media from album/general upload - no initial usage ref`);
      }
    } catch (e) {
      console.warn(`⚠️ Failed to parse storage path for usage tracking: ${storagePath}`, e);
    }

    mediaItem = {
      url: downloadURL,
      storagePath: storagePath,
      name: metadata.originalName || storagePath.split('/').pop(),
      uploadedAt: new Date().toISOString(),
      usedIn: usedIn
    };

    // Add to array
    if (mediaType === 'image') {
      updateData.images = FieldValue.arrayUnion(mediaItem);
    } else {
      updateData.videos = FieldValue.arrayUnion(mediaItem);
    }
  }

  // Update media count
  let newCount;
  if (isNewItem) {
    newCount = currentImages.length + currentVideos.length + 1;
  } else {
    newCount = currentImages.length + currentVideos.length;
  }

  updateData.mediaCount = newCount;

  // Set cover image if this is the first image
  if (mediaType === 'image' && !albumData.coverImage) {
    updateData.coverImage = downloadURL;
    console.log(`📸 Setting cover image for album ${albumId}`);
  }

  await albumRef.update(updateData);
  console.log(`✅ Updated album ${albumId} with ${isNewItem ? 'new' : 'existing'} ${mediaType}: count=${newCount}`);

  return {
    coverImage: updateData.coverImage || albumData.coverImage,
    mediaCount: newCount,
  };
}

/**
 * Update user's accessibleBookIds with cover image
 */
async function updateUserAccessibleBookIds(userId, bookId, coverImage) {
  const userRef = db.collection('users').doc(userId);
  const userDoc = await userRef.get();

  if (!userDoc.exists) {
    console.warn(`⚠️  User ${userId} does not exist`);
    return;
  }

  const userData = userDoc.data();
  let accessibleBookIds = userData.accessibleBookIds || [];

  // Convert old string array to object array if needed
  if (accessibleBookIds.length > 0 && typeof accessibleBookIds[0] === 'string') {
    // For old format, fetch book titles from Firestore
    const bookPromises = accessibleBookIds.map(async (id) => {
      const bookRef = db.collection('books').doc(id);
      const bookDoc = await bookRef.get();
      const bookData = bookDoc.exists ? bookDoc.data() : {};
      return {
        bookId: id,
        title: bookData.babyName || bookData.title || 'Untitled Book',
        coverImage: bookData.mediaCoverUrl || null,
      };
    });
    accessibleBookIds = await Promise.all(bookPromises);
  }

  // Find and update book entry
  const bookIndex = accessibleBookIds.findIndex(item => item.bookId === bookId);
  if (bookIndex >= 0) {
    accessibleBookIds[bookIndex].coverImage = coverImage;
  } else {
    // If book not found, it's likely an album (not a book), so don't add it to accessibleBookIds
    console.log(`ℹ️  Book ${bookId} not found in accessibleBookIds, skipping (likely an album)`);
    return;
  }

  await userRef.update({
    accessibleBookIds: accessibleBookIds,
    updatedAt: FieldValue.serverTimestamp(),
  });
  console.log(`✅ Updated user ${userId} accessibleBookIds with cover image`);
}

/**
 * Update user's accessibleAlbums
 */
async function updateUserAccessibleAlbums(userId, albumId, albumName, coverImage, mediaCount) {
  const userRef = db.collection('users').doc(userId);
  const userDoc = await userRef.get();

  if (!userDoc.exists) {
    console.warn(`⚠️  User ${userId} does not exist`);
    return;
  }

  const userData = userDoc.data();
  let accessibleAlbums = userData.accessibleAlbums || [];

  // Find and update or add album entry
  const albumIndex = accessibleAlbums.findIndex(item => item.id === albumId);
  if (albumIndex >= 0) {
    accessibleAlbums[albumIndex].coverImage = coverImage;
    accessibleAlbums[albumIndex].mediaCount = mediaCount;
    accessibleAlbums[albumIndex].updatedAt = new Date();
  } else {
    accessibleAlbums.push({
      id: albumId,
      coverImage: coverImage,
      type: 'book',
      name: albumName,
      mediaCount: mediaCount,
      updatedAt: new Date(),
    });
  }

  await userRef.update({
    accessibleAlbums: accessibleAlbums,
    updatedAt: FieldValue.serverTimestamp(),
  });
  console.log(`✅ Updated user ${userId} accessibleAlbums`);
}

/** Clips, narration and finished movies count towards the book owner's storage, but are not album media. */
exports.onRenderFileSaved = onObjectFinalized(
  { region: "us-central1", bucket: STORAGE_BUCKET },
  ({ data }) => onRenderSaved({
    db,
    bucket: admin.storage().bucket(data.bucket),
    path: data.name,
    bytes: parseInt(data.size || "0", 10) || 0,
    generation: data.generation,
  }),
);

exports.onRenderFileDeleted = onObjectDeleted(
  { region: "us-central1", bucket: STORAGE_BUCKET },
  ({ data }) => onRenderRemoved({ db, path: data.name, generation: data.generation }),
);

/**
 * Storage trigger function that runs when a file is uploaded
 * Updates albums/{albumId} document with URL in images/videos array
 */
exports.onMediaUpload = onObjectFinalized(
  {
    region: "us-central1",
    bucket: STORAGE_BUCKET,
  },
  async (event) => {
    const storagePath = event.data.name;
    const bucket = event.data.bucket;
    const metaSize = parseInt(event.data?.size || "0", 10) || 0;
    const quotaCounted =
      event.data?.metadata?.metadata?.quotaCounted === "true" ||
      event.data?.metadata?.customMetadata?.quotaCounted === "true";
    const customMetadata = event.data?.metadata?.customMetadata || {};

    console.log(`📸 Storage trigger fired for: ${storagePath}`);

    // --- AVATAR CLEANUP LOGIC ---
    // Check for avatar upload: {userId}/avatars/{filename}
    const avatarMatch = storagePath.match(/^([^/]+)\/avatars\/(.+)$/);
    if (avatarMatch) {
      const userId = avatarMatch[1];
      console.log(`👤 Avatar upload detected for user: ${userId}`);

      try {
        const bucketObj = admin.storage().bucket(bucket);
        // List all files in the user's avatar directory
        const [files] = await bucketObj.getFiles({ prefix: `${userId}/avatars/` });

        // Delete all files EXCEPT the one currently being processed
        const deletePromises = files
          .filter(file => file.name !== storagePath)
          .map(file => {
            console.log(`🗑️ Deleting old avatar: ${file.name}`);
            return file.delete();
          });

        if (deletePromises.length > 0) {
          await Promise.all(deletePromises);
          console.log(`✅ Cleanup complete: Deleted ${deletePromises.length} old avatar(s) for user ${userId}`);
        } else {
          console.log(`✨ No old avatars to delete.`);
        }

        return null; // Stop processing (avatars are not book media)
      } catch (error) {
        console.error("❌ Error cleaning up avatars:", error);
        return null;
      }
    }
    // -----------------------------

    // Skip if not a media file
    if (!storagePath || (!storagePath.includes('/media/image/') && !storagePath.includes('/media/video/'))) {
      console.log(`⏭️  Skipping non-media file: ${storagePath}`);
      return null;
    }

    try {
      // Parse storage path to extract metadata
      const metadata = parseStoragePath(storagePath);
      const billingUserId = await resolveStorageBillingUserId(metadata.bookId, metadata.userId);
      console.log(`📋 Parsed metadata:`, metadata);

      // Get or create album (metadata.bookId is the album ID)
      await getOrCreateAlbum(metadata.bookId, billingUserId);
      const albumId = metadata.bookId;

      // Generate download URL
      // Pass event.data as fileMetadata which should contain the necessary tokens
      const downloadURL = await getDownloadURL(bucket, storagePath, event.data);
      console.log(`🔗 Generated download URL for ${metadata.type}`);

      // Update album with new media
      const albumUpdate = await updateAlbumWithMedia(
        albumId,
        downloadURL,
        metadata.type,
        storagePath,
        { originalName: metadata.filename }
      );

      // Get album data for name
      const albumRef = db.collection('albums').doc(albumId);
      const albumDoc = await albumRef.get();
      const albumData = albumDoc.exists ? albumDoc.data() : {};
      const albumName = albumData.name || 'Untitled Album';

      // Add storage usage - if limit is reached, rollback the upload
      if (!quotaCounted && metaSize > 0) {
        try {
          const usage = await addStorageUsage(db, billingUserId, metaSize);
          // Update user's accessibleAlbums
          await updateUserAccessibleAlbums(
            metadata.userId,
            albumId,
            albumName,
            albumUpdate.coverImage,
            albumUpdate.mediaCount
          );

          console.log(
            `📈 [onMediaUpload] Storage usage updated: ` +
            `delta=+${metaSize}B before=${usage.before}B after=${usage.after}B billedUser=${billingUserId} uploader=${metadata.userId} ` +
            `albumId=${albumId} storagePath=${storagePath}`
          );
        } catch (usageErr) {
          console.error("⚠️ Storage limit reached on media upload:", usageErr);

          // Rollback: Delete the uploaded file using shared helper
          if (usageErr.code === 'resource-exhausted') {
            console.log(`🔄 Rolling back upload - deleting file and removing from album...`);

            try {
              // Use the shared deletion helper
              // Skip storage usage decrement since it was never incremented
              await deleteMediaInternal({
                storagePath,
                bookId: albumId,
                bookData: null, // Don't update user accessibleAlbums during rollback
                skipStorageUsage: true,
              });
              console.log(`✅ Rollback complete`);

              // Re-throw the error to notify the frontend
              throw usageErr;
            } catch (rollbackErr) {
              // If rollback itself fails, log but still throw original error
              if (rollbackErr.code !== 'resource-exhausted') {
                console.error("❌ Rollback failed:", rollbackErr);
              }
              // Still throw the original storage limit error
              throw usageErr;
            }
          } else {
            // For other errors, just log and continue
            console.error("⚠️ Non-critical error adding storage usage:", usageErr);
          }
        }
      }
      if (quotaCounted) {
        console.log(
          `ℹ️  [onMediaUpload] Skipping storage increment (quotaCounted=true): ` +
          `size=${metaSize}B billedUser=${billingUserId} uploader=${metadata.userId} albumId=${albumId} storagePath=${storagePath}`
        );
      } else if (metaSize <= 0) {
        console.warn(
          `⚠️ [onMediaUpload] Missing/zero size on upload event; skipping storage increment. ` +
          `rawSize=${event.data?.size} billedUser=${billingUserId} uploader=${metadata.userId} albumId=${albumId} storagePath=${storagePath}`
        );
      }

      console.log(`✅ Successfully processed media upload: ${storagePath} -> albums/${albumId}`);

      return { success: true, albumId };

    } catch (error) {
      console.error(`❌ Error processing media upload ${storagePath}:`, error);
      return null;
    }
  }
);

exports.onMediaDelete = onObjectDeleted(
  {
    region: "us-central1",
    bucket: STORAGE_BUCKET,
  },
  async (event) => {
    const storagePath = event.data.name;

    console.log(`🔔 [onMediaDelete] ========== TRIGGER FIRED ==========`);
    console.log(`🔔 [onMediaDelete] Storage path: ${storagePath}`);

    // Skip if not a media file
    if (!storagePath || (!storagePath.includes('/media/image/') && !storagePath.includes('/media/video/'))) {
      console.log(`⏭️  [onMediaDelete] Skipping non-media file deletion: ${storagePath}`);
      return null;
    }

    try {
      // Parse storage path to extract metadata
      const metadata = parseStoragePath(storagePath);
      const billingUserId = await resolveStorageBillingUserId(metadata.bookId, metadata.userId);

      console.log(`🔔 [onMediaDelete] Parsed metadata:`, JSON.stringify(metadata, null, 2));

      const albumRef = db.collection('albums').doc(metadata.bookId);
      const albumDoc = await albumRef.get();

      if (!albumDoc.exists) {
        console.log(`⚠️  [onMediaDelete] Album ${metadata.bookId} not found - nothing to update`);
        return null;
      }

      const albumData = albumDoc.data();
      const images = albumData.images || [];
      const videos = albumData.videos || [];

      console.log(`🔔 [onMediaDelete] Current album state - images: ${images.length}, videos: ${videos.length}`);

      // Find the URL that matches this storage path
      const updateData = {
        updatedAt: FieldValue.serverTimestamp(),
      };

      // Find URL to remove by matching storage path
      let mediaItemToRemove = null;
      if (metadata.type === 'image') {
        // Find image item that matches storage path EXACTLY
        console.log(`🔔 [onMediaDelete] Searching for image with storagePath: ${storagePath}`);
        mediaItemToRemove = images.find(item => {
          const itemObj = typeof item === 'string' ? { url: item } : item;
          const matches = itemObj.storagePath === storagePath;
          if (matches) {
            console.log(`🔔 [onMediaDelete] Found exact match:`, itemObj);
          }
          return matches;
        });

        console.log(`🔔 [onMediaDelete] Found matching image: ${!!mediaItemToRemove}`);

        if (mediaItemToRemove) {
          const itemUrl = typeof mediaItemToRemove === 'string' ? mediaItemToRemove : mediaItemToRemove.url;
          console.log(`🔔 [onMediaDelete] Will remove image:`, mediaItemToRemove);
          updateData.images = FieldValue.arrayRemove(mediaItemToRemove);
          const remainingImages = images.filter(item => {
            const itemObj = typeof item === 'string' ? { url: item } : item;
            return itemObj.url !== itemUrl;
          });
          updateData.mediaCount = remainingImages.length + videos.length;
          console.log(`🔔 [onMediaDelete] New mediaCount will be: ${updateData.mediaCount}`);

          // Update cover image if deleted image was cover
          if (albumData.coverImage === itemUrl) {
            const nextImage = remainingImages.length > 0
              ? (typeof remainingImages[0] === 'string' ? remainingImages[0] : remainingImages[0].url)
              : null;
            updateData.coverImage = nextImage;
            console.log(`🔔 [onMediaDelete] Updating cover image to: ${nextImage}`);
          }
        }
      } else {
        // Find video item that matches storage path EXACTLY
        console.log(`🔔 [onMediaDelete] Searching for video with storagePath: ${storagePath}`);
        mediaItemToRemove = videos.find(item => {
          const itemObj = typeof item === 'string' ? { url: item } : item;
          const matches = itemObj.storagePath === storagePath;
          if (matches) {
            console.log(`🔔 [onMediaDelete] Found exact match:`, itemObj);
          }
          return matches;
        });

        console.log(`🔔 [onMediaDelete] Found matching video: ${!!mediaItemToRemove}`);

        if (mediaItemToRemove) {
          console.log(`🔔 [onMediaDelete] Will remove video:`, mediaItemToRemove);
          updateData.videos = FieldValue.arrayRemove(mediaItemToRemove);
          const remainingVideos = videos.filter(item => {
            const itemObj = typeof item === 'string' ? { url: item } : item;
            const itemUrl = typeof mediaItemToRemove === 'string' ? mediaItemToRemove : mediaItemToRemove.url;
            return itemObj.url !== itemUrl;
          });
          updateData.mediaCount = images.length + remainingVideos.length;
          console.log(`🔔 [onMediaDelete] New mediaCount will be: ${updateData.mediaCount}`);
        }
      }

      if (!mediaItemToRemove) {
        console.log(`ℹ️  [onMediaDelete] No matching media found in album - likely already removed by deleteMediaAsset`);

        // Still decrement storage usage if we have size info
        const rawSize = event.data?.size;
        const sizeBytes = parseInt(rawSize || "0", 10) || 0;

        if (sizeBytes <= 0) {
          console.warn(
            `⚠️ [onMediaDelete] Missing/zero size on delete event; skipping storage decrement. ` +
            `rawSize=${rawSize} storagePath=${storagePath} bucket=${event.data?.bucket} metageneration=${event.data?.metageneration}`
          );
        } else {
          try {
            const usage = await addStorageUsage(db, billingUserId, -sizeBytes);
            console.log(
              `✅ [onMediaDelete] Storage usage updated (orphaned cleanup): ` +
              `delta=-${sizeBytes}B before=${usage.before}B after=${usage.after}B billedUser=${billingUserId} uploader=${metadata.userId}`
            );
          } catch (usageErr) {
            console.error("❌ [onMediaDelete] Failed to update storage usage:", usageErr);
          }
        }

        console.log(`✅ [onMediaDelete] Completed (no album update needed)`);
        return null;
      }

      const itemUrl = typeof mediaItemToRemove === 'string' ? mediaItemToRemove : mediaItemToRemove.url;

      // Clean up page references using usedIn tracking
      if (mediaItemToRemove.usedIn && mediaItemToRemove.usedIn.length > 0) {
        console.log(`🔔 [onMediaDelete] Found ${mediaItemToRemove.usedIn.length} page(s) using this media`);

        for (const usage of mediaItemToRemove.usedIn) {
          try {
            const pageRef = db
              .collection("books")
              .doc(usage.bookId)
              .collection("chapters")
              .doc(usage.chapterId)
              .collection("pages")
              .doc(usage.pageId);

            const pageSnap = await pageRef.get();
            if (pageSnap.exists) {
              const pageData = pageSnap.data() || {};
              const mediaArr = pageData.media || [];
              const embeddedMediaArr = pageData.embeddedMedia || [];
              const filtered = mediaArr.filter((m) => m.storagePath !== storagePath);
              const filteredEmbeddedMedia = embeddedMediaArr.filter(
                (m) => m.storagePath !== storagePath
              );

              if (
                filtered.length !== mediaArr.length
                || filteredEmbeddedMedia.length !== embeddedMediaArr.length
              ) {
                await pageRef.update({
                  media: filtered,
                  embeddedMedia: filteredEmbeddedMedia,
                });
                console.log(`✅ [onMediaDelete] Removed media from page ${usage.pageId} in book ${usage.bookId}`);
              }
            }
          } catch (err) {
            console.error(`⚠️ [onMediaDelete] Failed to clean up page ${usage.pageId}:`, err);
          }
        }
      } else {
        console.log(`ℹ️  [onMediaDelete] No page references to clean up (usedIn is empty)`);
      }

      console.log(`🔔 [onMediaDelete] Updating album document...`);
      await albumRef.update(updateData);

      // Update user's accessibleBookIds and accessibleAlbums
      const newCoverImage = updateData.coverImage !== undefined ? updateData.coverImage : albumData.coverImage;
      console.log(`🔔 [onMediaDelete] Updating user accessible lists...`);
      await updateUserAccessibleBookIds(metadata.userId, metadata.bookId, newCoverImage);

      const albumName = albumData.name || 'Untitled Album';
      await updateUserAccessibleAlbums(
        metadata.userId,
        metadata.bookId,
        albumName,
        newCoverImage,
        updateData.mediaCount
      );
      console.log(`✅ [onMediaDelete] Updated user accessible lists`);

      const rawSize = event.data?.size;
      const sizeBytes = parseInt(rawSize || "0", 10) || 0;
      if (sizeBytes <= 0) {
        console.warn(
          `⚠️ [onMediaDelete] Missing/zero size on delete event; skipping storage decrement. ` +
          `rawSize=${rawSize} storagePath=${storagePath} bucket=${event.data?.bucket} metageneration=${event.data?.metageneration}`
        );
      } else {
        try {
          const usage = await addStorageUsage(db, billingUserId, -sizeBytes);
          console.log(
            `✅ [onMediaDelete] Storage usage updated: ` +
            `delta=-${sizeBytes}B before=${usage.before}B after=${usage.after}B billedUser=${billingUserId} uploader=${metadata.userId}`
          );
        } catch (usageErr) {
          console.error("❌ [onMediaDelete] Failed to update storage usage:", usageErr);
        }
      }

      console.log(`✅ [onMediaDelete] ========== COMPLETED ==========`);
      return { success: true };
    } catch (error) {
      console.error(`❌ [onMediaDelete] Error processing deletion for ${storagePath}:`, error);
      return null;
    }
  }
);
