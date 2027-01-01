import { ALL_SLOTS, AnalysisSession, BriefItem, MAX_INPUT_CHARS } from "./types";

const STORAGE_KEY = "briefready:session:v1";

function isValidItem(value: unknown): value is BriefItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (typeof item.id !== "string" || typeof item.text !== "string") return false;
  if (
    typeof item.slot !== "string" ||
    !(ALL_SLOTS as readonly string[]).includes(item.slot)
  ) {
    return false;
  }
  if (
    item.status !== "confirmed" &&
    item.status !== "unclear" &&
    item.status !== "missing"
  ) {
    return false;
  }
  return true;
}

export function loadSavedSession(): AnalysisSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const session = parsed as Record<string, unknown>;
    if (typeof session.rawInput !== "string") return null;
    if (!Array.isArray(session.items)) return null;
    const validItems = session.items.filter(isValidItem);
    if (validItems.length === 0 && session.items.length > 0) return null;

    const mode =
      session.mode === "ai" ||
      session.mode === "rules-only" ||
      session.mode === "saved-example"
        ? session.mode
        : "rules-only";

    return {
      rawInput: session.rawInput.slice(0, MAX_INPUT_CHARS),
      maskedInput:
        typeof session.maskedInput === "string"
          ? session.maskedInput.slice(0, MAX_INPUT_CHARS)
          : session.rawInput.slice(0, MAX_INPUT_CHARS),
      mode,
      modeNotice:
        typeof session.modeNotice === "string" ? session.modeNotice : undefined,
      items: validItems,
      updatedAt:
        typeof session.updatedAt === "string"
          ? session.updatedAt
          : new Date().toISOString(),
    };
  } catch {
    // Corrupted localStorage or restricted storage: ignore safely
    return null;
  }
}

export function saveSession(session: AnalysisSession): boolean {
  if (typeof window === "undefined") return false;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
