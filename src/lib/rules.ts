import {
  BriefItem,
  CORE_SLOTS,
  ItemStatus,
  SLOT_META,
  SlotId,
} from "./types";
import { findAllVerifiedQuotes, verifyQuote } from "./verifier";

export interface RawExtractedItem {
  slot: SlotId;
  quote: string;
}

export const VAGUE_WORDS = [
  "modern",
  "simple",
  "asap",
  "quickly",
  "soon",
  "nice",
  "professional",
] as const;

const HEDGE_REGEX = /\b(maybe|might|not\s+sure)\b/i;
const NEGATION_REGEX = /\b(don['’]t|do\s+not|no\s+need|without)\b/i;

const VAGUE_WORD_SLOT: Record<(typeof VAGUE_WORDS)[number], SlotId> = {
  modern: "design",
  simple: "design",
  nice: "design",
  professional: "design",
  asap: "deadline",
  quickly: "deadline",
  soon: "deadline",
};

function isSentenceBoundary(text: string, index: number): boolean {
  const ch = text[index];
  if (ch === "\n" || ch === "!" || ch === "?") {
    return true;
  }
  if (ch === ".") {
    // Avoid splitting decimal numbers like $1.5k or version numbers like 2.0
    const prev = index > 0 ? text[index - 1] : "";
    const next = index + 1 < text.length ? text[index + 1] : "";
    if (/\d/.test(prev) && /\d/.test(next)) {
      return false;
    }
    return true;
  }
  return false;
}

/**
 * Extracts the whole sentence surrounding character range [start, end).
 */
export function extractEnclosingSentence(
  text: string,
  start: number,
  end: number
): string {
  let left = start;
  while (left > 0) {
    if (isSentenceBoundary(text, left - 1)) {
      break;
    }
    left -= 1;
  }

  let right = end;
  while (right < text.length) {
    if (isSentenceBoundary(text, right)) {
      right += 1;
      break;
    }
    right += 1;
  }

  return text.slice(left, right).trim();
}

export function findVagueWordInText(text: string): string | null {
  for (const word of VAGUE_WORDS) {
    const regex = new RegExp(`\\b${word}\\b`, "i");
    const match = text.match(regex);
    if (match) {
      return match[0];
    }
  }
  return null;
}

export interface EvaluatedStatus {
  status: ItemStatus;
  note?: string;
}

/**
 * Applies deterministic status rules to a verified quote span:
 * - Sentence containing maybe/might/not sure => Unclear
 * - Sentence containing don't/no need/without => Unclear + "Possible exclusion: confirm"
 * - Quote containing vague words (modern, simple, ASAP, quickly, soon, nice, professional) => Unclear
 */
export function evaluateQuoteStatus(
  sourceText: string,
  quote: string,
  start: number,
  end: number
): EvaluatedStatus {
  const sentence = extractEnclosingSentence(sourceText, start, end);
  const hasNegation = NEGATION_REGEX.test(sentence);
  const hasHedge = HEDGE_REGEX.test(sentence);
  const vagueMatch = findVagueWordInText(quote);

  if (hasNegation) {
    return {
      status: "unclear",
      note: "Possible exclusion: confirm",
    };
  }

  if (hasHedge) {
    return {
      status: "unclear",
      note: "Client sounded uncertain — confirm whether this is needed",
    };
  }

  if (vagueMatch) {
    return {
      status: "unclear",
      note: `Vague term "${vagueMatch}" needs specific criteria`,
    };
  }

  return { status: "confirmed" };
}

function makeItemId(prefix: string, index: number): string {
  return `${prefix}-${index}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Scans sourceText for uncaptured vague words and returns Unclear items for any
 * vague word whose span is not already covered by an existing item.
 */
export function scanVagueWordItems(
  sourceText: string,
  existingItems: BriefItem[]
): BriefItem[] {
  const added: BriefItem[] = [];
  let counter = 1;

  for (const word of VAGUE_WORDS) {
    const spans = findAllVerifiedQuotes(sourceText, word);
    for (const span of spans) {
      const covered = existingItems.some(
        (item) =>
          item.start !== null &&
          item.end !== null &&
          span.start >= item.start &&
          span.end <= item.end
      );
      if (covered) continue;

      const evaluated = evaluateQuoteStatus(
        sourceText,
        span.quote,
        span.start,
        span.end
      );
      added.push({
        id: makeItemId("vague", counter++),
        slot: VAGUE_WORD_SLOT[word],
        status: "unclear",
        text: span.quote,
        quote: span.quote,
        start: span.start,
        end: span.end,
        source: "rule",
        note:
          evaluated.note ??
          `Vague term "${span.quote}" needs specific criteria`,
      });
    }
  }

  return added;
}

/**
 * Ensures every core slot has at least one item by creating Missing items for empty core slots.
 * Optional slots like `constraints` are never marked Missing.
 */
export function ensureCoreSlotsChecklist(items: BriefItem[]): BriefItem[] {
  const presentSlots = new Set(items.map((item) => item.slot));
  const missingItems: BriefItem[] = [];

  CORE_SLOTS.forEach((slot, idx) => {
    if (!presentSlots.has(slot)) {
      missingItems.push({
        id: `missing-${slot}-${idx}`,
        slot,
        status: "missing",
        text: `No ${SLOT_META[slot].label.toLowerCase()} confirmed yet`,
        quote: null,
        start: null,
        end: null,
        source: "rule",
      });
    }
  });

  const slotOrder = new Map<SlotId, number>([
    ...CORE_SLOTS.map((s, i) => [s, i] as const),
    ["constraints", CORE_SLOTS.length],
  ]);

  return [...items, ...missingItems].sort((a, b) => {
    const orderDiff = (slotOrder.get(a.slot) ?? 99) - (slotOrder.get(b.slot) ?? 99);
    if (orderDiff !== 0) return orderDiff;
    return (a.start ?? Number.MAX_SAFE_INTEGER) - (b.start ?? Number.MAX_SAFE_INTEGER);
  });
}

/**
 * Processes raw AI-extracted items through strict verification, deterministic rules,
 * uncaptured vague-word detection, and core checklist completion.
 */
export function buildItemsFromAI(
  sourceText: string,
  rawItems: RawExtractedItem[]
): BriefItem[] {
  const verified: BriefItem[] = [];
  const seenKeys = new Set<string>();

  rawItems.forEach((raw, idx) => {
    const match = verifyQuote(sourceText, raw.quote);
    if (!match) return;

    const dedupeKey = `${raw.slot}:${match.start}:${match.end}`;
    if (seenKeys.has(dedupeKey)) return;
    seenKeys.add(dedupeKey);

    const evaluated = evaluateQuoteStatus(
      sourceText,
      match.quote,
      match.start,
      match.end
    );

    verified.push({
      id: makeItemId("ai", idx + 1),
      slot: raw.slot,
      status: evaluated.status,
      text: match.quote,
      quote: match.quote,
      start: match.start,
      end: match.end,
      source: "ai",
      note: evaluated.note,
    });
  });

  const extraVague = scanVagueWordItems(sourceText, verified);
  return ensureCoreSlotsChecklist([...verified, ...extraVague]);
}

/**
 * Rules-only analysis used when the API key is missing, offline, or failing.
 * Flags vague words, shows full checklist, and never auto-Confirms anything.
 */
export function buildItemsRulesOnly(sourceText: string): BriefItem[] {
  const vagueItems = scanVagueWordItems(sourceText, []);
  return ensureCoreSlotsChecklist(vagueItems);
}
