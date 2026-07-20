import { getLoggedInUser } from "@/services/stravaAuth";
import React, { useState, useEffect } from "react";

export const AdminPage: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState("");
  const [config, setConfig] = useState({
    challengeStartDate: "",
    enforcementStartDate: "",
  });
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState<string | null>(null);
  const [users, setUsers] = useState<{ userId: string; name: string }[]>([]);
  const [ov, setOv] = useState({ userId: "", date: "", status: "completed" });
  const [ovMsg, setOvMsg] = useState<string | null>(null);
  const [ovBusy, setOvBusy] = useState(false);

  useEffect(() => {
    const checkAdmin = async () => {
      try {
        const res = await fetch("/api/admin/me", { credentials: "include" });
        // Setting state re-renders to the dashboard — no page reload needed.
        setIsAuthenticated(res.ok);
      } catch {
        setIsAuthenticated(false);
      }
    };
    checkAdmin();
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    fetch("/api/admin/config", { credentials: "include" })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => c && setConfig(c))
      .catch(() => {});
    fetch("/api/leaderboard")
      .then((r) => (r.ok ? r.json() : []))
      .then((list: { userId: string; name: string }[]) =>
        setUsers(list.map((u) => ({ userId: u.userId, name: u.name }))),
      )
      .catch(() => {});
  }, [isAuthenticated]);

  const applyOverride = async () => {
    if (!ov.userId || !ov.date) {
      setOvMsg("Pick a user and a date.");
      return;
    }
    setOvBusy(true);
    setOvMsg(null);
    try {
      const res = await fetch("/api/admin/day-override", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(ov),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed");
      setOvMsg(
        `Done. ${data.name}: ${data.completedDays} done, ${data.sickDays} sick, streak ${data.currentStreak}.`,
      );
    } catch (e: any) {
      setOvMsg(e.message || "Failed");
    } finally {
      setOvBusy(false);
    }
  };

  const saveConfig = async () => {
    setSavingConfig(true);
    setConfigMsg(null);
    try {
      const res = await fetch("/api/admin/config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(config),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setConfig(data);
      setConfigMsg("Saved.");
    } catch (e: any) {
      setConfigMsg(e.message || "Save failed");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = getLoggedInUser();
    if (!user) {
      alert("Please connect with Strava first.");
      return;
    }

    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ password, athleteId: user.id }),
    });

    if (res.ok) {
      setIsAuthenticated(true);
    } else {
      alert("Not authorized");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) setFile(e.target.files[0]);
  };

  const handleUpload = async () => {
    if (!file) return;
    setUploading(true);
    setMessage(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/api/admin/upload", {
        method: "POST",
        body: formData,
        credentials: "include",
      });
      if (!response.ok) throw new Error("Upload failed");
      const data = await response.json();
      setMessage({ type: "success", text: `Success! Updated ${data.count} users.` });
    } catch {
      setMessage({
        type: "error",
        text: "Failed to upload file. Please check the format.",
      });
    } finally {
      setUploading(false);
    }
  };

  const downloadData = async () => {
    const res = await fetch("/api/admin/export", { credentials: "include" });
    if (!res.ok) {
      alert("Not authorized");
      return;
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "leaderboard_data.xlsx";
    a.click();
    window.URL.revokeObjectURL(url);
  };

  if (!isAuthenticated) {
    return (
      <div className="mx-auto mt-16 max-w-md animate-scale-in rounded-2xl border border-hairline bg-card p-8">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-500/10 text-2xl">
          🔐
        </div>
        <h1 className="text-xl font-black text-ink">Admin access</h1>
        <p className="mt-1 text-sm text-ink-secondary">
          Enter the admin password to manage leaderboard data.
        </p>
        <form onSubmit={handleLogin} className="mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-ink-secondary">
              Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-hairline bg-inset px-3.5 py-2.5 text-ink outline-none transition-all placeholder:text-ink-muted focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
              placeholder="Enter admin password"
            />
          </div>
          <button
            type="submit"
            className="w-full rounded-xl bg-gradient-brand py-2.5 font-bold text-white transition-all hover:brightness-105 active:scale-[0.98]"
          >
            Log in
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl animate-fade-in space-y-6">
      <h1 className="text-3xl font-black tracking-tight text-ink">
        Admin dashboard
      </h1>

      <div className="rounded-2xl border border-brand-500/20 bg-brand-500/[0.06] p-5">
        <h2 className="font-bold text-ink">How to update the leaderboard</h2>
        <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-ink-secondary">
          <li>Download the current data (Excel) below.</li>
          <li>Edit the file to fix any incorrect data.</li>
          <li>Keep the "User ID" column unchanged to update existing users.</li>
          <li>Upload the file back here to update the site.</li>
        </ol>
      </div>

      <div className="rounded-2xl border border-hairline bg-card p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
          Challenge dates
        </h3>
        <p className="mt-1 text-xs text-ink-muted">
          Set before the challenge goes live. Changing the start date after days
          have settled will shift the day buckets — treat as a setup-time knob.
        </p>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="flex-1 text-sm">
            <span className="mb-1 block font-medium text-ink-secondary">
              Challenge start
            </span>
            <input
              type="date"
              value={config.challengeStartDate}
              onChange={(e) =>
                setConfig((c) => ({ ...c, challengeStartDate: e.target.value }))
              }
              className="w-full rounded-xl border border-hairline bg-inset px-3.5 py-2.5 text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
            />
          </label>
          <label className="flex-1 text-sm">
            <span className="mb-1 block font-medium text-ink-secondary">
              Enforcement start
            </span>
            <input
              type="date"
              value={config.enforcementStartDate}
              onChange={(e) =>
                setConfig((c) => ({
                  ...c,
                  enforcementStartDate: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-hairline bg-inset px-3.5 py-2.5 text-ink outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/30"
            />
          </label>
          <button
            onClick={saveConfig}
            disabled={savingConfig}
            className="shrink-0 rounded-xl bg-gradient-brand px-6 py-2.5 font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
          >
            {savingConfig ? "Saving…" : "Save dates"}
          </button>
        </div>
        {configMsg && (
          <p className="mt-3 text-sm text-ink-secondary">{configMsg}</p>
        )}
      </div>

      <div className="rounded-2xl border border-hairline bg-card p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
          Day override
        </h3>
        <p className="mt-1 text-xs text-ink-muted">
          Force a single day's status (e.g. reconcile a pre-launch sick pass from
          WhatsApp). "Clear" unlocks the day so it settles automatically again.
        </p>
        <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_auto_auto_auto]">
          <select
            value={ov.userId}
            onChange={(e) => setOv((o) => ({ ...o, userId: e.target.value }))}
            className="rounded-xl border border-hairline bg-inset px-3.5 py-2.5 text-ink outline-none focus:border-brand-500"
          >
            <option value="">Select user…</option>
            {users.map((u) => (
              <option key={u.userId} value={u.userId}>
                {u.name}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={ov.date}
            onChange={(e) => setOv((o) => ({ ...o, date: e.target.value }))}
            className="rounded-xl border border-hairline bg-inset px-3.5 py-2.5 text-ink outline-none focus:border-brand-500"
          />
          <select
            value={ov.status}
            onChange={(e) => setOv((o) => ({ ...o, status: e.target.value }))}
            className="rounded-xl border border-hairline bg-inset px-3.5 py-2.5 text-ink outline-none focus:border-brand-500"
          >
            <option value="completed">completed</option>
            <option value="sick">sick</option>
            <option value="missed">missed</option>
            <option value="clear">clear</option>
          </select>
          <button
            onClick={applyOverride}
            disabled={ovBusy}
            className="rounded-xl bg-gradient-brand px-5 py-2.5 font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-50"
          >
            {ovBusy ? "…" : "Apply"}
          </button>
        </div>
        {ovMsg && <p className="mt-3 text-sm text-ink-secondary">{ovMsg}</p>}
      </div>

      <div className="rounded-2xl border border-hairline bg-card p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
          1 · Export data
        </h3>
        <button
          onClick={downloadData}
          className="mt-3 inline-flex items-center gap-2 rounded-xl border border-hairline bg-inset px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-brand-400/50 hover:text-brand-500"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
          </svg>
          Download current leaderboard (Excel)
        </button>
      </div>

      <div className="rounded-2xl border border-hairline bg-card p-6">
        <h3 className="text-sm font-semibold uppercase tracking-wide text-ink-muted">
          2 · Upload corrections
        </h3>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          <input
            type="file"
            accept=".xlsx, .xls"
            onChange={handleFileChange}
            className="block w-full text-sm text-ink-secondary file:mr-4 file:rounded-full file:border-0 file:bg-brand-500/10 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-brand-500 hover:file:bg-brand-500/20"
          />
          <button
            onClick={handleUpload}
            disabled={!file || uploading}
            className="shrink-0 rounded-xl bg-gradient-brand px-6 py-2.5 font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? "Uploading…" : "Update"}
          </button>
        </div>
        {message && (
          <div
            className={`mt-4 rounded-xl px-4 py-3 text-sm ${
              message.type === "success"
                ? "bg-good/10 text-good"
                : "bg-red-500/10 text-red-500"
            }`}
          >
            {message.text}
          </div>
        )}
      </div>
    </div>
  );
};
