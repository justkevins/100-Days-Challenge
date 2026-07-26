import { STRAVA_CLIENT_ID } from "../constants";

// The browser no longer holds Strava tokens — those live server-side (encrypted)
// and are used via the httpOnly session cookie set at token exchange. We keep
// only the athlete's PUBLIC profile in localStorage, purely for rendering the
// nav/hero before the first server round-trip.
const STORAGE_KEY_USER = "strava_user_profile";

export const initiateStravaAuth = () => {
  if (!STRAVA_CLIENT_ID) {
    alert("Please set STRAVA_CLIENT_ID in constants.ts");
    return;
  }

  const params = new URLSearchParams({
    client_id: STRAVA_CLIENT_ID,
    redirect_uri: `${window.location.origin}/api/auth/callback`,
    response_type: "code",
    approval_prompt: "auto",
    // `read` needed for /athlete/clubs (club-membership gate); activity:read_all for activities.
    scope: "read,activity:read_all",
  });

  window.location.href = `https://www.strava.com/oauth/authorize?${params.toString()}`;
};

export const handleAuthCallback = async (code: string) => {
  // credentials:"include" so the session cookie the server sets is stored.
  const response = await fetch("/api/auth/exchange", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    credentials: "include",
    body: JSON.stringify({ code }),
  });

  if (!response.ok) {
    // Surface the server's reason (e.g. not a club member) instead of a generic error.
    let message = "Failed to exchange token";
    try {
      const err = await response.json();
      if (err?.message) message = err.message;
    } catch {
      // non-JSON body — keep default
    }
    throw new Error(message);
  }

  const data = await response.json();

  // Server returns only the public athlete profile now — no tokens.
  localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(data.athlete));

  return data.athlete;
};

export const getLoggedInUser = () => {
  const userStr = localStorage.getItem(STORAGE_KEY_USER);
  return userStr ? JSON.parse(userStr) : null;
};

export const isLoggedIn = () => {
  return !!localStorage.getItem(STORAGE_KEY_USER);
};

export const logout = async () => {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
    });
  } catch {
    // Best effort — clear the client either way.
  }
  localStorage.removeItem(STORAGE_KEY_USER);
  window.location.reload();
};
