"use client";

import { useState, useEffect } from "react";
import { Check, SlidersHorizontal, X } from "lucide-react";

const STORAGE_KEY = "toffee_cookie_preferences";

interface CookiePrefs {
  essential: boolean;
  preferences: boolean;
  analytics: boolean;
}

const DEFAULT_PREFS: CookiePrefs = {
  essential: true,
  preferences: true,
  analytics: false,
};

export function CookiePreferencesButton() {
  const [open, setOpen] = useState(false);
  const [prefs, setPrefs] = useState<CookiePrefs>(DEFAULT_PREFS);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CookiePrefs>;
        setTimeout(() => {
          setPrefs({
            essential: true,
            preferences: parsed.preferences ?? true,
            analytics: parsed.analytics ?? false,
          });
        }, 0);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const persist = (next: CookiePrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      setOpen(false);
    }, 900);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="btn-primary py-3 px-6 text-sm inline-flex items-center gap-2"
      >
        <SlidersHorizontal className="w-4 h-4" />
        Manage Cookie Preferences
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cookie Preferences"
        >
          <div className="w-full max-w-md rounded-2xl border border-navy-800 bg-navy-900 p-6 text-left shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">Cookie Preferences</h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="p-1.5 rounded-lg text-navy-400 hover:text-white hover:bg-navy-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-navy-400 mb-5 leading-relaxed">
              Essential storage is required for authentication and session security. Customize optional categories below.
            </p>

            <div className="space-y-3 mb-6">
              <div className="flex items-center justify-between p-3 rounded-xl bg-navy-950/70 border border-navy-800">
                <div>
                  <p className="text-sm font-semibold text-white">Essential Cookies</p>
                  <p className="text-xs text-navy-400">Firebase Auth &amp; security tokens</p>
                </div>
                <span className="text-xs font-semibold text-accent-emerald">Always Active</span>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-navy-950/70 border border-navy-800 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-white">Theme &amp; UI Preferences</p>
                  <p className="text-xs text-navy-400">Saves theme mode and interface options</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.preferences}
                  onChange={(e) => setPrefs((p) => ({ ...p, preferences: e.target.checked }))}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>

              <label className="flex items-center justify-between p-3 rounded-xl bg-navy-950/70 border border-navy-800 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-white">Anonymous Diagnostics</p>
                  <p className="text-xs text-navy-400">Helps improve performance and stability</p>
                </div>
                <input
                  type="checkbox"
                  checked={prefs.analytics}
                  onChange={(e) => setPrefs((p) => ({ ...p, analytics: e.target.checked }))}
                  className="h-4 w-4 accent-emerald-500"
                />
              </label>
            </div>

            {saved ? (
              <div className="flex items-center justify-center gap-2 py-2.5 rounded-xl bg-accent-emerald/20 text-accent-emerald text-sm font-semibold">
                <Check className="w-4 h-4" /> Preferences Saved
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 justify-end">
                <button
                  type="button"
                  onClick={() => persist({ essential: true, preferences: false, analytics: false })}
                  className="btn-secondary py-2 px-4 text-xs"
                >
                  Reject Optional
                </button>
                <button
                  type="button"
                  onClick={() => persist(prefs)}
                  className="btn-primary py-2 px-4 text-xs"
                >
                  Save Preferences
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
