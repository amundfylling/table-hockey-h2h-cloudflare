// Header behaviour: the phone menu on every page, and the theme button on the standalone
// pages (tournament, ratings and so on; the main page sets its theme in main.js).
import { setTheme, toggleTheme } from "./theme.js";
import { safeStorageGet, STORAGE_KEYS } from "./state.js";

export function setMenuOpen(open) {
  const menu = document.getElementById("mobile-menu");
  const toggle = document.getElementById("menu-toggle");
  if (!menu || !toggle) return;
  const hadFocus = menu.contains(document.activeElement);
  menu.hidden = !open;
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
  toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  if (!open && hadFocus) toggle.focus();
}

export function initMenu() {
  document.getElementById("menu-toggle")?.addEventListener("click", () => {
    setMenuOpen(Boolean(document.getElementById("mobile-menu")?.hidden));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setMenuOpen(false);
  });
}

export function initChrome() {
  const saved = safeStorageGet(STORAGE_KEYS.theme, null);
  const preferred = saved === "dark" || saved === "light"
    ? saved
    : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  setTheme(preferred, { persist: saved === "dark" || saved === "light" });
  document.getElementById("theme-toggle")?.addEventListener("click", toggleTheme);
  initMenu();
}
