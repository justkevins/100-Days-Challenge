import React from "react";

export const Support: React.FC = () => {
  return (
    <div className="mx-auto max-w-2xl animate-fade-in space-y-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight text-ink">Support</h1>
        <p className="mt-2 text-ink-secondary">
          Need help with Stride100? If you have trouble connecting your Strava
          account or syncing activities, we're here to help.
        </p>
      </div>

      <div className="rounded-2xl border border-hairline bg-card p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500/10 text-2xl">
            ✉️
          </div>
          <div>
            <div className="text-sm text-ink-muted">Email us</div>
            <a
              href="mailto:kevinshabee@gmail.com"
              className="text-lg font-bold text-ink transition-colors hover:text-brand-500"
            >
              kevinshabee@gmail.com
            </a>
          </div>
        </div>
        <p className="mt-4 text-sm text-ink-muted">
          We usually respond within 24–48 hours.
        </p>
      </div>

      <div className="rounded-2xl border border-hairline bg-card p-6">
        <h2 className="font-bold text-ink">Common questions</h2>
        <div className="mt-4 space-y-4 text-sm">
          <div>
            <div className="font-semibold text-ink">
              My latest run isn't showing up.
            </div>
            <p className="mt-1 text-ink-secondary">
              Syncing is limited to once every 15 minutes. Wait for the cooldown,
              then hit Sync again. Make sure the activity finished uploading to
              Strava first.
            </p>
          </div>
          <div>
            <div className="font-semibold text-ink">
              It says my connection expired.
            </div>
            <p className="mt-1 text-ink-secondary">
              Strava sessions time out periodically. Just reconnect with the
              Connect Strava button and you're set.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
