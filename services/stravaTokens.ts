// services/stravaTokens.ts
// Server-side Strava token vault. Wraps the raw dataManager row CRUD with
// encryption so the rest of the server works with plaintext tokens while the
// DB only ever holds ciphertext.
import { encryptSecret, decryptSecret } from "./crypto";
import {
  upsertStravaTokenRow,
  getStravaTokenRow,
  deleteStravaTokenRow,
} from "./dataManager";

export interface StravaTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number; // unix seconds (Strava's `expires_at`)
  scope: string | null;
}

export const saveStravaTokens = (athleteId: string, t: StravaTokens): void => {
  upsertStravaTokenRow({
    athleteId: String(athleteId),
    accessToken: encryptSecret(t.accessToken),
    refreshToken: encryptSecret(t.refreshToken),
    expiresAt: t.expiresAt,
    scope: t.scope,
  });
};

export const getStravaTokens = (athleteId: string): StravaTokens | null => {
  const row = getStravaTokenRow(String(athleteId));
  if (!row) return null;
  return {
    accessToken: decryptSecret(row.access_token),
    refreshToken: decryptSecret(row.refresh_token),
    expiresAt: row.expires_at,
    scope: row.scope,
  };
};

export const deleteStravaTokens = (athleteId: string): void => {
  deleteStravaTokenRow(String(athleteId));
};

// Refresh a few seconds early so a token doesn't expire mid-request.
const EXPIRY_SKEW_SECONDS = 60;

export class NoStravaTokensError extends Error {
  constructor(athleteId: string) {
    super(`No Strava tokens stored for athlete ${athleteId}`);
    this.name = "NoStravaTokensError";
  }
}

// Returns a currently-valid Strava access token for the athlete, transparently
// refreshing (and persisting the rotated tokens) when the stored one is at or
// near expiry. This is the fix for "sync silently breaks ~6h after login" —
// the stored refresh_token is now actually used.
export const getValidAccessToken = async (
  athleteId: string,
): Promise<string> => {
  const tokens = getStravaTokens(athleteId);
  if (!tokens) throw new NoStravaTokensError(athleteId);

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (tokens.expiresAt - EXPIRY_SKEW_SECONDS > nowSeconds) {
    return tokens.accessToken;
  }

  const params = new URLSearchParams({
    client_id: process.env.STRAVA_CLIENT_ID!,
    client_secret: process.env.STRAVA_CLIENT_SECRET!,
    grant_type: "refresh_token",
    refresh_token: tokens.refreshToken,
  });

  const response = await fetch("https://www.strava.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });

  const data = await response.json();
  if (!response.ok) {
    // Refresh token itself is invalid/revoked — the athlete must reconnect.
    const err = new Error(
      `Strava token refresh failed: ${data?.message || response.status}`,
    );
    (err as any).stravaRefreshFailed = true;
    throw err;
  }

  // Strava rotates the refresh_token on some refreshes; persist whatever it
  // returns (falling back to the existing one if omitted).
  saveStravaTokens(athleteId, {
    accessToken: data.access_token,
    refreshToken: data.refresh_token ?? tokens.refreshToken,
    expiresAt: data.expires_at,
    scope: tokens.scope,
  });

  return data.access_token;
};
