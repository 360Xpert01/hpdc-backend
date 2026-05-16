const admin = require("firebase-admin");
const fs = require("fs");
const { logger } = require('../utils/logger');

let message = null;
let serviceAccount = null;

function getServiceAccount() {
  if (serviceAccount) return serviceAccount;
  try {
    serviceAccount = JSON.parse(
      fs.readFileSync("./firebase-cred.json", "utf8")
    );
  } catch (error) {
    logger.warn({ err: error.message }, 'Failed to load firebase-cred.json');
  }
  return serviceAccount;
}

function initializeFirebase() {
  if (process.env.FIREBASE_ENABLED !== 'true') {
    logger.debug('Firebase disabled (FIREBASE_ENABLED!=true), skipping init');
    return;
  }

  const account = getServiceAccount();
  if (!account) {
    logger.error('Firebase enabled but firebase-cred.json could not be loaded — push notifications will not work');
    return;
  }

  admin.initializeApp({
    credential: admin.credential.cert(account),
  });
  message = admin.messaging();
  logger.info('Firebase Admin SDK initialized');
}

async function collectivePush({ tokens, payload = {}, data = {} }) {
  if (!message) throw new Error("Firebase not initialized.");
  if (!Array.isArray(tokens) || tokens.length <= 0) throw new Error("Invalid tokens.");

  const response = await message.sendEachForMulticast({
    tokens,
    notification: payload,
    data
  });

  const failedTokens = [];
  if (response.failureCount > 0) {
    response.responses.forEach((resp, idx) => {
      if (!resp.success) {
        failedTokens.push({ token: tokens[idx], message: resp.error.message });
      }
    });
  }
  return failedTokens;
}

async function pushToDevice(token, data) {
  if (!message) throw new Error("Firebase not initialized.");
  await message.send({
    token,
    notification: {
      title: "Single notification",
      body: "Hello device!",
    },
    data
  });
}

function getFirebaseAdmin() { return admin; }

module.exports = { initializeFirebase, getFirebaseAdmin, collectivePush, pushToDevice };
