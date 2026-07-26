// services/session.ts
// Athlete session, mirroring the admin JWT-cookie pattern already used in
// server.ts (httpOnly + sameSite=strict + secure-in-prod). The cookie carries
// only the Strava athlete id; the actual Strava tokens live server-side
// (services/stravaTokens.ts) and never reach the browser.
import jwt from "jsonwebtoken";
import type { Request, Response, NextFunction } from "express";

export const SESSION_COOKIE = "session_token";
const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 days

export interface AthleteSession {
  athleteId: string;
}

// Express doesn't type `req.athleteId`; requireAthlete attaches it.
export interface AuthedRequest extends Request {
  athleteId?: string;
}

export const setAthleteSession = (res: Response, athleteId: string): void => {
  const token = jwt.sign(
    { athleteId: String(athleteId) },
    process.env.JWT_SECRET!,
    { expiresIn: SESSION_TTL_SECONDS },
  );

  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    maxAge: SESSION_TTL_SECONDS * 1000,
  });
};

export const clearAthleteSession = (res: Response): void => {
  res.clearCookie(SESSION_COOKIE);
};

export const getAthleteSession = (req: Request): AthleteSession | null => {
  const token = (req as any).cookies?.[SESSION_COOKIE];
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
      athleteId: string;
    };
    return { athleteId: String(decoded.athleteId) };
  } catch {
    return null;
  }
};

export const requireAthlete = (
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
) => {
  const session = getAthleteSession(req);
  if (!session) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  req.athleteId = session.athleteId;
  next();
};
