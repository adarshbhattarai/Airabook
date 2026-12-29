const { onCall, HttpsError } = require("firebase-functions/v2/https");
const logger = require("firebase-functions/logger");
const admin = require("firebase-admin");
const { FieldValue } = require("firebase-admin/firestore");
const publications = require("./services/publicationService");

if (!admin.apps.length) {
  admin.initializeApp();
}
const db = admin.firestore();

const callable = (name, handler) => onCall(
  { region: "us-central1", cors: true, timeoutSeconds: 300, memory: "512MiB" },
  async (request) => {
    if (!request.auth?.uid) throw new HttpsError("unauthenticated", "Sign in to publish.");
    const { bookId, kind, description } = request.data || {};
    try {
      return await handler({
        db,
        FieldValue,
        bucketName: admin.storage().bucket().name,
        bookId,
        kind,
        description,
        uid: request.auth.uid,
        isAdmin: request.auth.token?.admin === true,
        log: logger,
      });
    } catch (error) {
      if (error instanceof publications.PublishError) throw new HttpsError(error.code, error.message);
      logger.error(`${name} failed:`, error);
      throw new HttpsError("internal", "Something went wrong. Please try again.");
    }
  }
);

exports.getPublishOptions = callable("getPublishOptions", publications.getOptions);
exports.publishToDashboard = callable("publishToDashboard", publications.publish);
exports.unpublishFromDashboard = callable("unpublishFromDashboard", async (args) => {
  await publications.unpublish(args);
  return { success: true };
});
