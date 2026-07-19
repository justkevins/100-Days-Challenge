import React, { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  initiateStravaAuth,
  getLoggedInUser,
  logout,
} from "../services/stravaAuth";
import { isWhitelistedAdminAthlete } from "../utils/admin";
import { ThemeToggle } from "./ThemeToggle";
import { Logo } from "./Logo";

interface StravaProfile {
  id: number | string;
  firstname: string;
  lastname: string;
  profile: string;
}

const StravaButton: React.FC<{ compact?: boolean }> = ({ compact }) => (
  <button
    onClick={initiateStravaAuth}
    className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-gradient-brand font-semibold text-white shadow-sm transition-all hover:shadow-[0_8px_24px_-8px_var(--brand-glow)] hover:brightness-105 active:scale-95 ${
      compact ? "px-3 py-2 text-xs" : "px-4 py-2 text-sm"
    }`}
  >
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
      <path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.599h4.172L10.463 0l-7 13.828h4.169" />
    </svg>
    Connect Strava
  </button>
);

export const Layout: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const location = useLocation();
  const path = location.pathname;
  const [user, setUser] = useState<StravaProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const currentUser = getLoggedInUser();
    setUser(currentUser);
    setIsAdmin(isWhitelistedAdminAthlete(currentUser?.id));

    if (!currentUser) return;

    fetch("/api/admin/me", { credentials: "include" })
      .then((res) => {
        if (res.ok) setIsAdmin(true);
      })
      .catch(() => {});
  }, []);

  const navLink = (route: string, label: string) => {
    const active = path === route;
    return (
      <Link
        to={route}
        className={`relative rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
          active
            ? "text-brand-500"
            : "text-ink-secondary hover:text-ink"
        }`}
      >
        {label}
        {active && (
          <span className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand-500" />
        )}
      </Link>
    );
  };

  return (
    <div className="flex min-h-screen flex-col font-sans">
      <nav className="sticky top-0 z-50 border-b border-hairline bg-page/80 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between gap-3">
            {/* Brand */}
            <Link to="/">
              <Logo markClassName="h-9 w-9" wordmarkClassName="text-lg sm:text-xl" />
            </Link>

            {/* Desktop nav */}
            <div className="hidden items-center gap-1 md:flex">
              {navLink("/", "Leaderboard")}
              {navLink("/about", "About & Rules")}
            </div>

            {/* Right controls */}
            <div className="flex items-center gap-2 sm:gap-3">
              <ThemeToggle />
              {user ? (
                <div className="flex items-center gap-3">
                  <div className="hidden text-right sm:block">
                    <div className="text-sm font-semibold leading-tight text-ink">
                      {user.firstname} {user.lastname}
                    </div>
                    <button
                      onClick={logout}
                      className="text-xs text-ink-muted transition-colors hover:text-brand-500"
                    >
                      Log out
                    </button>
                  </div>
                  <img
                    src={user.profile}
                    alt="Profile"
                    className="h-9 w-9 rounded-full object-cover ring-2 ring-hairline"
                  />
                </div>
              ) : (
                <StravaButton compact />
              )}
            </div>
          </div>

          {/* Mobile nav row */}
          <div className="flex items-center justify-center gap-2 pb-3 md:hidden">
            <Link
              to="/"
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ${
                path === "/"
                  ? "bg-brand-500/15 text-brand-500"
                  : "bg-inset text-ink-secondary"
              }`}
            >
              Leaderboard
            </Link>
            <Link
              to="/about"
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ${
                path === "/about"
                  ? "bg-brand-500/15 text-brand-500"
                  : "bg-inset text-ink-secondary"
              }`}
            >
              About & Rules
            </Link>
            {user && (
              <button
                onClick={logout}
                className="whitespace-nowrap rounded-full bg-inset px-3 py-1.5 text-sm font-medium text-ink-secondary"
              >
                Log out
              </button>
            )}
          </div>
        </div>
      </nav>

      <main className="flex-grow">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </div>
      </main>

      <footer className="border-t border-hairline bg-card">
        <div className="mx-auto flex max-w-6xl flex-col items-center gap-2.5 px-4 py-4 text-xs text-ink-muted sm:flex-row sm:justify-between sm:gap-4">
          <Logo markClassName="h-5 w-5" wordmarkClassName="text-sm" />
          <p className="order-last text-center sm:order-none">
            Built by AI. Kevin handled the consequences. · Not affiliated with Strava.
          </p>
          <div className="flex items-center gap-3">
            <Link to="/about" className="transition-colors hover:text-brand-500">
              About
            </Link>
            <span className="text-hairline">•</span>
            <Link
              to="/support"
              className="transition-colors hover:text-brand-500"
            >
              Support
            </Link>
            {isAdmin && (
              <>
                <span className="text-hairline">•</span>
                <Link
                  to="/admin"
                  className="transition-colors hover:text-brand-500"
                >
                  Admin
                </Link>
              </>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
};
