import {
  BriefItem,
  CORE_SLOTS,
  ItemStatus,
  SLOT_META,
  SlotId,
} from "./types";
import { findAllVerifiedQuotes, verifyQuote } from "./verifier";
import { applyContradictionChecks } from "./contradictions";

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
  "jaldi se",
  "jaldi",
  "turant",
  "fatafat",
  "accha sa",
  "achha sa",
  "acha sa",
  "badhiya sa",
  "badiya sa",
  "sahi sa",
  "sundar sa",
] as const;

const HEDGE_REGEX =
  /\b(maybe|might|not\s+sure|shayad|shaayad|lagta\s+hai|ho\s+sakta\s+hai|confirm\s+nahi|pata\s+nahi|fix\s+nahi|decide\s+nahi|decided\s+nahi)\b/i;
const EXCLUSION_NEGATION_REGEX =
  /\b(don['’]t|do\s+not|no\s+need|without|nahi\s+chahiye|nhi\s+chahiye|nahin\s+chahiye|zaroorat\s+nahi|zarurat\s+nahi|need\s+nahi|bina|mat\s+(?:rakho|dalna|lagana|karna|chahiye))\b/i;
const GENERAL_HINGLISH_NEGATION_REGEX = /\b(nahi|nhi|nahin)\b/i;

const VAGUE_WORD_SLOT: Record<(typeof VAGUE_WORDS)[number], SlotId> = {
  modern: "design",
  simple: "design",
  nice: "design",
  professional: "design",
  asap: "deadline",
  quickly: "deadline",
  soon: "deadline",
  "jaldi se": "deadline",
  jaldi: "deadline",
  turant: "deadline",
  fatafat: "deadline",
  "accha sa": "design",
  "achha sa": "design",
  "acha sa": "design",
  "badhiya sa": "design",
  "badiya sa": "design",
  "sahi sa": "design",
  "sundar sa": "design",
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
    const escaped = word.replace(/\s+/g, "\\s+");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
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
 * - Sentence containing maybe/might/not sure or Hinglish hedges (shayad, confirm nahi, etc.) => Unclear
 * - Sentence containing don't/no need/without or Hinglish negations (nahi, bina, etc.) => Unclear + "Possible exclusion: confirm"
 * - Quote containing vague words (English or Hinglish like jaldi, accha sa) => Unclear
 */
export function evaluateQuoteStatus(
  sourceText: string,
  quote: string,
  start: number,
  end: number
): EvaluatedStatus {
  const sentence = extractEnclosingSentence(sourceText, start, end);
  const hasExplicitNegation = EXCLUSION_NEGATION_REGEX.test(sentence);
  const hasHedge = HEDGE_REGEX.test(sentence);
  const hasBareHinglishNegation = GENERAL_HINGLISH_NEGATION_REGEX.test(sentence);
  const vagueMatch = findVagueWordInText(quote);

  if (hasExplicitNegation) {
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

  if (hasBareHinglishNegation) {
    return {
      status: "unclear",
      note: "Possible exclusion: confirm",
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
      const covered = [...existingItems, ...added].some(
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

const CONTENT_OWNERSHIP_REGEX =
  /\b(?:we|i|they|you)(?:['’]ll|['’]re|['’]ve)?\b[\s\p{L}'’-]{0,25}\b(?:send|provide|supply|share|upload|write|written|handle|manage|prepare|deliver|give|own|approve|have)\b|\b(?:our|my|client|the)\s+(?:team|staff|lead|manager|owner|writer|designer)\b[\s\p{L}'’-]{0,20}\b(?:will\s+)?(?:send|provide|supply|share|upload|write|written|handle|manage|prepare|deliver|give|own|approve|have)\b|\b(?:written|provided|supplied|handled|sent|uploaded|prepared)\s+by\b|\b(?:hum|ham|main|mein|humari\s+team)\b[\s\p{L}'’-]{0,20}\b(?:bhej|de|denge|dunga|bhejenge|upload\s+karenge|likh)\b/iu;

const RESPONSIBILITY_CONTENT_REGEX =
  /\b(?:photo|photos|image|images|headshot|headshots|picture|pictures|logo|logos|text|copy|content|assets|video|videos|wording)\b/i;

export function contentItemCoversResponsibility(text: string): boolean {
  return CONTENT_OWNERSHIP_REGEX.test(text);
}

export function responsibilityItemCoversContent(text: string): boolean {
  return RESPONSIBILITY_CONTENT_REGEX.test(text);
}

/**
 * Ensures every core slot has at least one item by creating Missing items for empty core slots.
 * Optional slots like `constraints` are never marked Missing.
 * Also handles cross-slot satisfaction when a confirmed content item specifies ownership
 * (e.g. "We'll send the photos") or a confirmed responsibility item specifies content assets.
 */
export function ensureCoreSlotsChecklist(items: BriefItem[]): BriefItem[] {
  const nonMissing = items.filter((item) => item.status !== "missing");
  const hasDirectContent = nonMissing.some((item) => item.slot === "content");
  const hasDirectResp = nonMissing.some(
    (item) => item.slot === "responsibilities"
  );

  const coveredRespByContent = nonMissing.some(
    (item) =>
      item.slot === "content" &&
      item.status === "confirmed" &&
      contentItemCoversResponsibility(item.text)
  );
  const coveredContentByResp = nonMissing.some(
    (item) =>
      item.slot === "responsibilities" &&
      item.status === "confirmed" &&
      responsibilityItemCoversContent(item.text)
  );

  const isSlotCovered = (slot: SlotId): boolean => {
    if (nonMissing.some((item) => item.slot === slot)) return true;
    if (slot === "responsibilities" && coveredRespByContent) return true;
    if (slot === "content" && coveredContentByResp) return true;
    return false;
  };

  // Preserve explicitly kept Missing placeholders only if their slot is still uncovered
  const keptItems = items
    .filter((item) => item.status !== "missing" || !isSlotCovered(item.slot))
    .map((item) => {
      if (
        item.slot === "content" &&
        item.status === "confirmed" &&
        !hasDirectResp &&
        contentItemCoversResponsibility(item.text) &&
        !item.note
      ) {
        return { ...item, note: "Also covers Responsibilities" };
      }
      if (
        item.slot === "responsibilities" &&
        item.status === "confirmed" &&
        !hasDirectContent &&
        responsibilityItemCoversContent(item.text) &&
        !item.note
      ) {
        return { ...item, note: "Also covers Content & assets" };
      }
      return item;
    });

  const presentOrCovered = new Set<SlotId>(
    keptItems.map((item) => item.slot)
  );
  if (coveredRespByContent) presentOrCovered.add("responsibilities");
  if (coveredContentByResp) presentOrCovered.add("content");

  const missingItems: BriefItem[] = [];
  CORE_SLOTS.forEach((slot, idx) => {
    if (!presentOrCovered.has(slot)) {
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

  const getMsgOrder = (messageId?: string): number => {
    if (!messageId) return 1;
    const match = messageId.match(/^msg-(\d+)/);
    return match ? Number(match[1]) : 1;
  };

  return [...keptItems, ...missingItems].sort((a, b) => {
    const orderDiff = (slotOrder.get(a.slot) ?? 99) - (slotOrder.get(b.slot) ?? 99);
    if (orderDiff !== 0) return orderDiff;
    const msgDiff = getMsgOrder(a.messageId) - getMsgOrder(b.messageId);
    if (msgDiff !== 0) return msgDiff;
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
  const seenContentRespSpans = new Set<string>();

  rawItems.forEach((raw, idx) => {
    const match = verifyQuote(sourceText, raw.quote);
    if (!match) return;

    const spanKey = `${match.start}:${match.end}`;
    if (raw.slot === "content" || raw.slot === "responsibilities") {
      if (seenContentRespSpans.has(spanKey)) return;
      seenContentRespSpans.add(spanKey);
    }

    const dedupeKey = `${raw.slot}:${spanKey}`;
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
  const checklist = ensureCoreSlotsChecklist([...verified, ...extraVague]);
  return applyContradictionChecks(checklist).items;
}

/**
 * Rules-only analysis used when the API key is missing, offline, or failing.
 * Flags vague words, shows full checklist, and never auto-Confirms anything.
 */
export function buildItemsRulesOnly(sourceText: string): BriefItem[] {
  const vagueItems = scanVagueWordItems(sourceText, []);
  return ensureCoreSlotsChecklist(vagueItems);
}
