import React, { useEffect, useState } from "react";
import { handleAuthCallback } from "../services/stravaAuth";

interface Props {
  code: string;
  onSuccess: () => void;
}

export const AuthCallbackPage: React.FC<Props> = ({ code, onSuccess }) => {
  const [status, setStatus] = useState<"loading" | "error" | "success">(
    "loading",
  );
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    const exchangeToken = async () => {
      try {
        await handleAuthCallback(code);
        setStatus("success");
        window.history.replaceState({}, document.title, window.location.pathname);
        onSuccess();
      } catch (err: any) {
        console.error(err);
        setStatus("error");
        setErrorMsg(err.message || "Unknown authentication error");
      }
    };
    exchangeToken();
  }, [code, onSuccess]);

  if (status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page p-4">
        <div className="max-w-md rounded-3xl border border-hairline bg-card p-8 text-center">
          <div className="mb-4 text-5xl">⚠️</div>
          <h1 className="text-xl font-black text-ink">Authentication failed</h1>
          <p className="mt-2 text-ink-secondary">{errorMsg}</p>
          <a
            href="/"
            className="mt-6 inline-block font-semibold text-brand-500 hover:underline"
          >
            Return home
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-page">
      <div className="text-center">
        <div className="mx-auto mb-5 h-12 w-12 animate-spin rounded-full border-4 border-brand-500/30 border-t-brand-500" />
        <h2 className="text-xl font-black text-ink">Connecting to Strava…</h2>
        <p className="mt-2 text-ink-secondary">
          Please wait while we secure your session.
        </p>
      </div>
    </div>
  );
};
