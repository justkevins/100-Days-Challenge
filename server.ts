import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import cookieParser from "cookie-parser";

import dotenv from "dotenv";
import path from "path";

const envFile =
  process.env.NODE_ENV === "production"
    ? ".env.prod"
    : process.env.NODE_ENV === "qa"
      ? ".env.qa"
      : ".env";

dotenv.config({
  path: path.resolve(process.cwd(), envFile),
});

import express from "express";
import { createServer as createViteServer } from "vite";
import fs from "fs";
import multer from "multer";
import cors from "cors";
import {
  getLeaderboardData,
  saveLeaderboardData,
  parseExcelFile,
  generateExcelTemplate,
  getSyncMeta,
  saveSyncMeta,
  upsertUser,
  getUserStats,
  setDayOverride,
  clearDayOverride,
} from "./services/dataManager";
import {
  writeDayDistances,
  settleUser,
  settleAllUsers,
} from "./services/settlementStore";
import {
  saveStravaTokens,
  deleteStravaTokens,
  getValidAccessToken,
  NoStravaTokensError,
} from "./services/stravaTokens";
import {
  fetchAthleteActivities,
  fetchAthleteProfile,
  fetchAthleteClubs,
  StravaAuthError,
} from "./services/stravaServer";
import { bucketByIstDay } from "./services/processor";
import { getChallengeConfig, setChallengeConfig } from "./services/config";
import {
  setAthleteSession,
  clearAthleteSession,
  getAthleteSession,
  requireAthlete,
  type AuthedRequest,
} from "./services/session";
import { SYNC_COOLDOWN_MS } from "./constants";

const upload = multer({ storage: multer.memoryStorage() });

// Fail fast at startup if required secrets are missing/malformed, instead of
// crashing obscurely at request time (e.g. jwt.sign on undefined).
function validateEnv() {
  const required = [
    "STRAVA_CLIENT_ID",
    "STRAVA_CLIENT_SECRET",
    "STRAVA_REDIRECT_URI",
    "JWT_SECRET",
    "ADMIN_PASSWORD_HASH",
    "TOKEN_ENCRYPTION_KEY",
  ];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(
      `FATAL: missing required env vars: ${missing.join(", ")} (checked ${envFile}). See .env.example.`,
    );
    process.exit(1);
  }

  const key = Buffer.from(process.env.TOKEN_ENCRYPTION_KEY!.trim(), "hex");
  if (key.length !== 32) {
    console.error(
      "FATAL: TOKEN_ENCRYPTION_KEY must be 64 hex chars (32 bytes). " +
        'Generate: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"',
    );
    process.exit(1);
  }
}

// Simple in-memory rate limiter for admin login (brute-force defense).
// Per-IP: max failed attempts per rolling window; a success clears the count.
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const loginAttempts = new Map<string, { count: number; firstAt: number }>();

const loginRateState = (ip: string) => {
  const rec = loginAttempts.get(ip);
  if (!rec) return { limited: false, retryAfterMs: 0 };
  if (Date.now() - rec.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.delete(ip);
    return { limited: false, retryAfterMs: 0 };
  }
  const limited = rec.count >= LOGIN_MAX_ATTEMPTS;
  return { limited, retryAfterMs: rec.firstAt + LOGIN_WINDOW_MS - Date.now() };
};

const recordLoginFailure = (ip: string) => {
  const rec = loginAttempts.get(ip);
  if (!rec || Date.now() - rec.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, firstAt: Date.now() });
  } else {
    rec.count++;
  }
};

const clearLoginAttempts = (ip: string) => loginAttempts.delete(ip);

// Allowed browser origins for CORS. Comma-separated ALLOWED_ORIGINS in prod/qa;
// dev falls back to localhost. Replaces the old reflect-any `origin: true`.
function corsOrigins(): string[] {
  const fromEnv = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  if (fromEnv.length) return fromEnv;
  return [`http://localhost:${3000}`, "http://127.0.0.1:3000"];
}

async function startServer() {
  validateEnv();
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const allowedOrigins = corsOrigins();
  console.log("Allowed origins:", allowedOrigins.join(", "));
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    }),
  );
  app.use(express.json());
  app.use(cookieParser());

  // API Routes
  app.get("/api/leaderboard", (req, res) => {
    // Settle everyone first so days past their cutoff (auto-sick / missed) are
    // reflected even for users who haven't synced.
    settleAllUsers();
    res.json(getLeaderboardData(getChallengeConfig().enforcementStartDate));
  });

  // Public challenge config (dates) — the client reads these instead of
  // hardcoding constants.
  app.get("/api/config", (req, res) => {
    res.json(getChallengeConfig());
  });

  const requireAdmin = (req, res, next) => {
    const token = req.cookies.admin_token;

    if (!token) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
        role: string;
        athleteId: number;
      };

      const allowedAdmins =
        process.env.ADMIN_ATHLETES?.split(",").map((id) => id.trim()) || [];

      if (
        decoded.role !== "admin" ||
        !allowedAdmins.includes(String(decoded.athleteId))
      ) {
        return res.status(403).json({ error: "Forbidden" });
      }

      next();
    } catch {
      return res.status(401).json({ error: "Invalid session" });
    }
  };

  const COOLDOWN_REASON =
    "You can sync once every 15 minutes to avoid duplicate updates and unnecessary Strava API requests.";

  // Authenticated, server-computed sync. The athlete is identified by the
  // session cookie (never the request body); the server fetches from Strava
  // itself and derives the stats, so the leaderboard can't be forged.
  app.post("/api/sync", requireAthlete, async (req: AuthedRequest, res) => {
    const userId = req.athleteId!;
    const syncMeta = getSyncMeta();
    const now = Date.now();
    const lastSyncedAt = syncMeta[userId];

    if (lastSyncedAt) {
      const lastSyncTime = new Date(lastSyncedAt).getTime();
      const nextAllowedAt = lastSyncTime + SYNC_COOLDOWN_MS;

      if (!Number.isNaN(lastSyncTime) && now < nextAllowedAt) {
        return res.status(429).json({
          error: "Sync cooldown active",
          reason: COOLDOWN_REASON,
          lastSyncedAt,
          nextAllowedAt: new Date(nextAllowedAt).toISOString(),
          retryAfterMs: nextAllowedAt - now,
        });
      }
    }

    try {
      // Fetch from the admin-configured challenge start, not a baked-in date,
      // so the window follows the current challenge.
      const cfg = getChallengeConfig();
      const accessToken = await getValidAccessToken(userId);
      const [profile, activities] = await Promise.all([
        fetchAthleteProfile(accessToken),
        fetchAthleteActivities(accessToken, cfg.challengeStartDate),
      ]);

      // Server derives everything. Bucket activities to IST days, write the
      // distances into days that still accept them (unsettled / pre-cutoff),
      // then settle — client-submitted stats are ignored entirely.
      upsertUser({ userId, name: profile.name, avatarUrl: profile.avatarUrl });
      writeDayDistances(userId, bucketByIstDay(activities), cfg, now);
      settleUser(userId, cfg, now);
      const userStats = getUserStats(userId, cfg.enforcementStartDate);

      const syncedAt = new Date(now).toISOString();
      syncMeta[userId] = syncedAt;
      saveSyncMeta(syncMeta);

      return res.json({
        success: true,
        syncedAt,
        nextAllowedAt: new Date(now + SYNC_COOLDOWN_MS).toISOString(),
        reason: COOLDOWN_REASON,
        stats: userStats,
      });
    } catch (err: any) {
      // Token missing / refresh rejected / Strava 401 → the connection is dead;
      // clear the session so the client prompts a reconnect.
      if (
        err instanceof NoStravaTokensError ||
        err instanceof StravaAuthError ||
        err?.stravaRefreshFailed
      ) {
        clearAthleteSession(res);
        return res
          .status(401)
          .json({ error: "Strava connection expired", reconnect: true });
      }
      console.error("Sync failed:", err);
      return res.status(502).json({ error: "Failed to sync from Strava" });
    }
  });

  app.get("/api/sync-status/:userId", (req, res) => {
    const userId = String(req.params.userId || "").trim();

    if (!userId) {
      return res.status(400).json({ error: "Missing user ID" });
    }

    const syncMeta = getSyncMeta();
    const lastSyncedAt = syncMeta[userId];

    if (!lastSyncedAt) {
      return res.json({
        canSync: true,
        lastSyncedAt: null,
        nextAllowedAt: null,
        retryAfterMs: 0,
        reason:
          "You can sync once every 15 minutes to avoid duplicate updates and unnecessary Strava API requests.",
      });
    }

    const now = Date.now();
    const lastSyncTime = new Date(lastSyncedAt).getTime();
    const nextAllowedAt = lastSyncTime + SYNC_COOLDOWN_MS;
    const retryAfterMs = Math.max(0, nextAllowedAt - now);

    return res.json({
      canSync: retryAfterMs === 0,
      lastSyncedAt,
      nextAllowedAt: new Date(nextAllowedAt).toISOString(),
      retryAfterMs,
      reason:
        "You can sync once every 15 minutes to avoid duplicate updates and unnecessary Strava API requests.",
    });
  });

  app.post("/api/admin/login", async (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const { limited, retryAfterMs } = loginRateState(ip);
    if (limited) {
      return res.status(429).json({
        error: "Too many login attempts. Try again later.",
        retryAfterMs,
      });
    }

    const { password, athleteId } = req.body;

    if (!password || !athleteId) {
      return res.status(400).json({ error: "Missing credentials" });
    }

    // ✅ Check athlete whitelist
    const allowedAdmins =
      process.env.ADMIN_ATHLETES?.split(",").map((id) => id.trim()) || [];

    if (!allowedAdmins.includes(String(athleteId))) {
      recordLoginFailure(ip);
      return res.status(403).json({ error: "Not an admin user" });
    }

    // ✅ Verify password
    const valid = await bcrypt.compare(
      password,
      process.env.ADMIN_PASSWORD_HASH!,
    );

    if (!valid) {
      recordLoginFailure(ip);
      return res.status(401).json({ error: "Invalid password" });
    }

    clearLoginAttempts(ip);

    // ✅ Create admin session
    const token = jwt.sign(
      {
        role: "admin",
        athleteId,
      },
      process.env.JWT_SECRET!,
      { expiresIn: "8h" },
    );

    res.cookie("admin_token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
    });

    res.json({ success: true });
  });

  app.post("/api/auth/exchange", async (req, res) => {
    const { code } = req.body;

    if (!code) {
      return res.status(400).json({ error: "Missing code" });
    }

    try {
      const params = new URLSearchParams({
        client_id: process.env.STRAVA_CLIENT_ID!,
        client_secret: process.env.STRAVA_CLIENT_SECRET!,
        code,
        grant_type: "authorization_code",
        redirect_uri: process.env.STRAVA_REDIRECT_URI!,
      });

      const response = await fetch("https://www.strava.com/oauth/token", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
      });

      const data = await response.json();

      if (!response.ok) {
        console.error("STRAVA ERROR:", data);
        return res.status(400).json(data);
      }

      // Persist tokens server-side (encrypted) and open an athlete session.
      // The tokens are the server's now and never go to the browser — the
      // client only needs the public athlete profile for UI.
      const athleteId = data.athlete?.id ? String(data.athlete.id) : null;
      if (!athleteId) {
        return res.status(400).json({ error: "Strava returned no athlete" });
      }

      // Club gate: only members of the challenge's Strava club get in. Needs
      // the `read` scope (requested in stravaAuth.ts). If STRAVA_CLUB_ID is
      // unset we skip the check (open access) rather than lock everyone out.
      const clubId = process.env.STRAVA_CLUB_ID;
      if (clubId) {
        try {
          const clubs = await fetchAthleteClubs(data.access_token);
          const isMember = clubs.some((c) => c.id === String(clubId));
          if (!isMember) {
            return res.status(403).json({
              error: "not_in_club",
              message:
                "You must be a member of the challenge's Strava club to join.",
            });
          }
        } catch (e) {
          console.error("Club membership check failed:", e);
          return res
            .status(502)
            .json({ error: "Could not verify club membership" });
        }
      }

      try {
        saveStravaTokens(athleteId, {
          accessToken: data.access_token,
          refreshToken: data.refresh_token,
          expiresAt: data.expires_at,
          scope: data.scope ?? null,
        });
        setAthleteSession(res, athleteId);
      } catch (e) {
        console.error("Failed to persist Strava session:", e);
        return res.status(500).json({ error: "Failed to establish session" });
      }

      res.json({ athlete: data.athlete });
    } catch (err) {
      console.error("Exchange failed:", err);
      res.status(500).json({ error: "Token exchange failed" });
    }
  });

  // Who is the current athlete? Lets the client verify login against the
  // httpOnly session cookie instead of trusting localStorage.
  app.get("/api/session", (req, res) => {
    const session = getAthleteSession(req);
    if (!session) {
      return res.status(401).json({ authenticated: false });
    }
    res.json({ authenticated: true, athleteId: session.athleteId });
  });

  // Clear the session cookie and revoke our stored tokens for this athlete.
  app.post("/api/auth/logout", (req, res) => {
    const session = getAthleteSession(req);
    clearAthleteSession(res);
    if (session) {
      try {
        deleteStravaTokens(session.athleteId);
      } catch (e) {
        console.error("Failed to delete tokens on logout:", e);
      }
    }
    res.json({ success: true });
  });

  app.post(
    "/api/admin/upload",
    requireAdmin,
    upload.single("file"),
    (req, res) => {
      if (!req.file) {
        return res.status(400).json({ error: "No file uploaded" });
      }

      try {
        // We need to merge the uploaded data with existing data to preserve avatars/metadata if missing in Excel
        // But the requirement says Admin "changes" data.
        // Strategy: Parse Excel -> Update matching users in DB.
        const cfg = getChallengeConfig();
        const currentData = getLeaderboardData(cfg.enforcementStartDate);
        const newData = parseExcelFile(req.file.buffer, cfg.challengeStartDate);

        // Create a map of current data for quick lookup
        const currentMap = new Map(currentData.map((u) => [u.userId, u]));

        newData.forEach((newUser) => {
          if (currentMap.has(newUser.userId)) {
            // Merge: Keep existing avatar if new one is generic/empty, overwrite stats
            const existing = currentMap.get(newUser.userId)!;
            currentMap.set(newUser.userId, {
              ...existing,
              ...newUser,
              avatarUrl: existing.avatarUrl || newUser.avatarUrl, // Prefer existing avatar if available
            });
          } else {
            currentMap.set(newUser.userId, newUser);
          }
        });

        const mergedData = Array.from(currentMap.values());
        saveLeaderboardData(mergedData);
        res.json({
          message: "Leaderboard updated successfully",
          count: mergedData.length,
        });
      } catch (error) {
        console.error("Error processing file:", error);
        res.status(500).json({ error: "Failed to process Excel file" });
      }
    },
  );

  app.get("/api/admin/export", requireAdmin, (req, res) => {
    try {
      const cfg = getChallengeConfig();
      const currentData = getLeaderboardData(cfg.enforcementStartDate);
      const buffer = generateExcelTemplate(currentData, cfg.challengeStartDate); // Now passes actual data
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="leaderboard_data.xlsx"',
      );
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      );
      res.send(buffer);
    } catch (error) {
      console.error("Error generating export:", error);
      res.status(500).json({ error: "Failed to generate export" });
    }
  });

  app.get("/api/admin/me", requireAdmin, (req, res) => {
    res.json({ role: "admin" });
  });

  app.get("/api/admin/config", requireAdmin, (req, res) => {
    res.json(getChallengeConfig());
  });

  app.put("/api/admin/config", requireAdmin, (req, res) => {
    try {
      res.json(setChallengeConfig(req.body || {}));
    } catch (e: any) {
      res.status(400).json({ error: e.message || "Invalid config" });
    }
  });

  // Force (or clear) a single day's status for a user. `status: "clear"`
  // unlocks the day so settlement re-decides it. Re-settles the user afterward
  // so downstream open days reflect the new sick-pass budget.
  app.post("/api/admin/day-override", requireAdmin, (req, res) => {
    const { userId, date, status } = req.body || {};
    if (!userId || !/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) {
      return res.status(400).json({ error: "userId and valid date required" });
    }
    if (status === "clear") {
      clearDayOverride(String(userId), date);
    } else if (["completed", "sick", "missed"].includes(status)) {
      setDayOverride({ userId: String(userId), date, status });
    } else {
      return res
        .status(400)
        .json({ error: "status must be completed|sick|missed|clear" });
    }
    const cfg = getChallengeConfig();
    settleUser(String(userId), cfg, Date.now());
    res.json(getUserStats(String(userId), cfg.enforcementStartDate));
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    // Serve static files in production
    const distPath = path.join(process.cwd(), "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.use((req, res) => {
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
