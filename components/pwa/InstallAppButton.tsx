"use client";

import { useEffect, useState } from "react";
import { canPromptInstall, isIos, isStandalone, onInstallAvailabilityChange, promptInstall } from "@/lib/pwa";

const DISMISS_KEY = "cadence_install_dismissed_at";
const DISMISS_DAYS = 30;

function dismissedRecently(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

// A quiet "Install app" row for the sidebar. Shown only when the browser can
// install Cadence (or on iOS, where it's Share → Add to Home Screen), never
// once installed, and hidden for a month after "Not now".
export default function InstallAppButton() {
  const [available, setAvailable] = useState(false);
  const [ios, setIos] = useState(false);
  const [showIosHint, setShowIosHint] = useState(false);
  const [hidden, setHidden] = useState(true);

  useEffect(() => {
    if (isStandalone()) return;
    setHidden(dismissedRecently());
    setIos(isIos());
    setAvailable(canPromptInstall());
    return onInstallAvailabilityChange(() => setAvailable(canPromptInstall()));
  }, []);

  if (hidden || (!available && !ios)) return null;

  function dismiss() {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch {}
    setHidden(true);
  }

  async function install() {
    if (available) {
      if (await promptInstall()) setHidden(true);
    } else {
      setShowIosHint((v) => !v);
    }
  }

  return (
    <div className="px-1">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={install}
          aria-expanded={ios && !available ? showIosHint : undefined}
          className="flex min-h-11 items-center gap-2 rounded-control text-sm text-fg-muted hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3v12" /><path d="m7 10 5 5 5-5" /><path d="M5 21h14" />
          </svg>
          Install app
        </button>
        <button type="button" onClick={dismiss} className="min-h-11 rounded-control px-1 text-xs text-fg-subtle hover:text-fg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2">
          Not now
        </button>
      </div>
      {showIosHint && (
        <p className="pb-1 text-xs leading-snug text-fg-muted">
          In Safari, tap <span className="font-medium text-fg">Share</span>, then{" "}
          <span className="font-medium text-fg">Add to Home Screen</span>.
        </p>
      )}
    </div>
  );
}
