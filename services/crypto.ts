// services/crypto.ts
// Server-only symmetric encryption for secrets at rest (Strava tokens).
// AES-256-GCM: authenticated encryption, random 96-bit IV per message.
import crypto from "crypto";

const ALGO = "aes-256-gcm";

const KEY_HELP =
  'Generate one with:  node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"\n' +
  "then add it to your .env / .env.qa / .env.prod as TOKEN_ENCRYPTION_KEY.";

// Resolved lazily (not at import time) so a missing key doesn't stop the whole
// server from booting — it only blocks the flows that actually touch tokens,
// with an actionable message. Fail-fast startup validation is a Phase 2 concern.
const getKey = (): Buffer => {
  const raw = process.env.TOKEN_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error(`TOKEN_ENCRYPTION_KEY is not set.\n${KEY_HELP}`);
  }
  const key = Buffer.from(raw.trim(), "hex");
  if (key.length !== 32) {
    throw new Error(
      `TOKEN_ENCRYPTION_KEY must be 64 hex characters (32 bytes); got ${key.length} bytes.\n${KEY_HELP}`,
    );
  }
  return key;
};

// Returns "ivB64:tagB64:cipherB64" — a single self-describing string.
export const encryptSecret = (plaintext: string): string => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, getKey(), iv);
  const enc = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    iv.toString("base64"),
    tag.toString("base64"),
    enc.toString("base64"),
  ].join(":");
};

export const decryptSecret = (payload: string): string => {
  const [ivB64, tagB64, dataB64] = payload.split(":");
  if (!ivB64 || !tagB64 || !dataB64) {
    throw new Error("Malformed encrypted payload");
  }
  const decipher = crypto.createDecipheriv(
    ALGO,
    getKey(),
    Buffer.from(ivB64, "base64"),
  );
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(dataB64, "base64")),
    decipher.final(),
  ]).toString("utf8");
};
