// services/stravaServer.ts
// Server-side Strava activity fetch. The browser no longer talks to Strava —
// the server does, keyed off an authenticated session, so leaderboard numbers
// are derived from Strava rather than trusted from the client.
import { StravaActivity, ActivityType } from "../types";

const STRAVA_API_BASE = "https://www.strava.com/api/v3";
const PER_PAGE = 200; // Strava's max
const MAX_PAGES = 10; // safety cap (2000 activities) to bound pathological loops

const mapType = (raw: string): ActivityType => {
  if (raw === "Run") return ActivityType.Run;
  if (raw === "Walk") return ActivityType.Walk;
  if (raw === "Hike") return ActivityType.Hike;
  return ActivityType.Other;
};

export class StravaAuthError extends Error {
  constructor() {
    super("Strava rejected the access token");
    this.name = "StravaAuthError";
  }
}

export interface AthleteProfile {
  id: string;
  name: string;
  avatarUrl: string;
}

// Current athlete identity, sourced from Strava at sync time so the leaderboard
// name/avatar stay fresh and aren't taken from client-submitted data.
export const fetchAthleteProfile = async (
  accessToken: string,
): Promise<AthleteProfile> => {
  const response = await fetch(`${STRAVA_API_BASE}/athlete`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    if (response.status === 401) throw new StravaAuthError();
    throw new Error(
      `Failed to fetch athlete profile from Strava (status ${response.status})`,
    );
  }

  const a = (await response.json()) as any;
  return {
    id: String(a.id),
    name: `${a.firstname ?? ""} ${a.lastname ?? ""}`.trim() || `Athlete ${a.id}`,
    avatarUrl: a.profile ?? "",
  };
};

// The athlete's club memberships. Used to gate login to members of the
// challenge's Strava club — a non-member never gets a session. Needs the
// `read` scope (broader than activity:read_all), so the OAuth scope string
// must request it.
export const fetchAthleteClubs = async (
  accessToken: string,
): Promise<{ id: string; name: string }[]> => {
  const response = await fetch(`${STRAVA_API_BASE}/athlete/clubs`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    if (response.status === 401) throw new StravaAuthError();
    throw new Error(
      `Failed to fetch athlete clubs from Strava (status ${response.status})`,
    );
  }

  const data = (await response.json()) as any[];
  return data.map((c) => ({ id: String(c.id), name: c.name }));
};

// Fetches all of the athlete's activities since the challenge start, paging
// until Strava returns a short/empty page. Maps raw Strava rows to our
// StravaActivity shape (distance already in meters).
export const fetchAthleteActivities = async (
  accessToken: string,
  startDate: string,
): Promise<StravaActivity[]> => {
  const afterTimestamp = Math.floor(new Date(startDate).getTime() / 1000);

  const all: StravaActivity[] = [];

  for (let page = 1; page <= MAX_PAGES; page++) {
    const url =
      `${STRAVA_API_BASE}/athlete/activities` +
      `?after=${afterTimestamp}&per_page=${PER_PAGE}&page=${page}`;

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!response.ok) {
      if (response.status === 401) throw new StravaAuthError();
      throw new Error(
        `Failed to fetch activities from Strava (status ${response.status})`,
      );
    }

    const data = (await response.json()) as any[];

    for (const item of data) {
      all.push({
        id: item.id.toString(),
        name: item.name,
        distance: item.distance, // already meters
        type: mapType(item.type),
        start_date: item.start_date, // UTC — anchors the IST day
        start_date_local: item.start_date_local,
        moving_time: item.moving_time,
      });
    }

    if (data.length < PER_PAGE) break; // last page reached
  }

  return all;
};
