// Light / dark theme. Light is the default; dark only when the person has
// chosen it (saved per browser in localStorage). The operating system's
// setting is not followed. `.dark` on <html> switches the palette for the
// whole app.

export type Theme = "light" | "dark";
export const THEME_KEY = "cadence-theme";

// Runs inline in <head>, before first paint, so someone who chose dark never
// sees a white flash. Kept tiny and dependency-free; storage can throw (private mode).
export const THEME_BOOT_SCRIPT = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");` +
  `document.documentElement.classList.toggle("dark",t==="dark");}catch(e){}})();`;

export function currentTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Storage unavailable — the choice still applies for this page view.
  }
}
