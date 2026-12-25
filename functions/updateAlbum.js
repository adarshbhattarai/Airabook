const { onCall, HttpsError } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const FieldValue = require("firebase-admin/firestore").FieldValue;
const { PUBLICATIONS, publicationId } = require("./services/publicationService");
const { unusedCoverPath } = require("./services/albumCover");

/** Deletes the old cover file, but only when nothing uses it any more. The album is read again, after the change. */
async function deleteUnusedCover({ db, albumId, bookId, oldCover }) {
    try {
        const linked = bookId ? [
            db.collection("books").doc(bookId),
            ...["book", "movie"].map((kind) => db.collection(PUBLICATIONS).doc(publicationId(kind, bookId))),
        ] : [];
        const [albumSnap, ...others] = await db.getAll(db.collection("albums").doc(albumId), ...linked);
        const coverPath = unusedCoverPath({
            oldCover,
            albumId,
            album: albumSnap.data(),
            otherLinks: others.flatMap((snap) => [snap.data()?.coverImageUrl, snap.data()?.coverUrl]),
        });
        if (!coverPath) {
            logger.log(`Kept the old cover file of album ${albumId}`);
            return;
        }
        await admin.storage().bucket().file(coverPath).delete({ ignoreNotFound: true });
        logger.log(`🗑️ Deleted old cover image: ${coverPath}`);
    } catch (err) {
        logger.warn(`⚠️ Could not delete old cover image:`, err?.message);
        // Don't fail the update if cover deletion fails
    }
}

exports.updateAlbum = onCall(
    { region: "us-central1", cors: true },
    async (request) => {
        const { data, auth } = request;

        logger.log("updateAlbum called at:", new Date().toISOString());
        logger.log("Received data:", JSON.stringify(data, null, 2));

        // Check authentication
        if (!auth) {
            throw new HttpsError(
                "unauthenticated",
                "User must be authenticated to update an album."
            );
        }

        const { albumId, name } = data;
        // The page sends `newCoverImage`, which versions of this function that delete photos do not know and ignore.
        // `coverImage` still comes from browser tabs opened before that.
        const coverImage = data.newCoverImage !== undefined ? data.newCoverImage : data.coverImage;
        const userId = auth.uid;

        if (!albumId) {
            throw new HttpsError("invalid-argument", "Album ID is required.");
        }

        const db = admin.firestore();
        const albumRef = db.collection("albums").doc(albumId);

        try {
            // Get current album to verify ownership
            const albumDoc = await albumRef.get();
            if (!albumDoc.exists) {
                throw new HttpsError("not-found", "Album not found.");
            }

            const albumData = albumDoc.data();
            if (albumData.accessPermission.ownerId !== userId) {
                throw new HttpsError("permission-denied", "You do not have permission to update this album.");
            }

            const updates = {
                updatedAt: FieldValue.serverTimestamp(),
            };

            if (name && name.trim()) {
                updates.name = name.trim();
            }

            if (coverImage !== undefined) {
                updates.coverImage = coverImage;
            }

            await albumRef.update(updates);
            logger.log(`✅ Album ${albumId} updated`);

            // If this album is linked to a book, also update the book document
            if (albumData.type === "book" && albumData.bookId) {
                try {
                    const bookRef = db.collection("books").doc(albumData.bookId);
                    const bookSnap = await bookRef.get();

                    if (bookSnap.exists) {
                        const bookUpdates = {};

                        if (name && name.trim()) {
                            bookUpdates.babyName = name.trim();
                            bookUpdates.titleLower = name.trim().toLowerCase();
                        }

                        if (coverImage !== undefined) {
                            bookUpdates.coverImageUrl = coverImage;
                        }

                        if (Object.keys(bookUpdates).length > 0) {
                            bookUpdates.updatedAt = FieldValue.serverTimestamp();
                            await bookRef.update(bookUpdates);
                            logger.log(`✅ Synced changes to linked book ${albumData.bookId}`);
                        }
                    }
                } catch (bookError) {
                    logger.warn(`⚠️ Failed to update linked book:`, bookError?.message);
                    // Don't fail the whole operation if book update fails
                }
            }

            // Update user's accessibleAlbums
            const userRef = db.collection("users").doc(userId);
            const userDoc = await userRef.get();

            if (userDoc.exists) {
                const userData = userDoc.data();
                const accessibleAlbums = userData.accessibleAlbums || [];

                const updatedAccessibleAlbums = accessibleAlbums.map(album => {
                    if (album.id === albumId) {
                        return {
                            ...album,
                            ...(name && { name: name.trim() }),
                            ...(coverImage !== undefined && { coverImage }),
                            updatedAt: new Date(),
                        };
                    }
                    return album;
                });

                await userRef.update({
                    accessibleAlbums: updatedAccessibleAlbums,
                    updatedAt: FieldValue.serverTimestamp(),
                });
                logger.log(`👤 User ${userId} accessibleAlbums updated`);
            }

            if (coverImage !== undefined && coverImage !== albumData.coverImage && albumData.coverImage) {
                await deleteUnusedCover({ db, albumId, bookId: albumData.bookId, oldCover: albumData.coverImage });
            }

            return {
                success: true,
                // Tells the page that the cover was saved.
                ...(coverImage !== undefined && { coverImage }),
                message: "Album updated successfully",
            };

        } catch (error) {
            logger.error("Error updating album:", error);
            throw new HttpsError("internal", "Failed to update album.");
        }
    }
);
