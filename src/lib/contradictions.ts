import { BriefItem, ClientMessage, SlotId } from "./types";

export interface ContradictionConflict {
  id: string;
  kind: "date" | "count" | "page_list";
  slot: SlotId;
  itemIds: string[];
  quotes: [string, string];
  messageLabels: [string, string];
  summary: string;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  single: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

function parseCountToken(raw: string): number | null {
  const lower = raw.toLowerCase();
  if (lower in WORD_NUMBERS) return WORD_NUMBERS[lower];
  const n = Number(lower);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function singularizeUnit(unit: string): string {
  const lower = unit.toLowerCase();
  if (lower.endsWith("ies")) return `${lower.slice(0, -3)}y`;
  if (lower.endsWith("s") && lower.length > 2) return lower.slice(0, -1);
  return lower;
}

export function extractDateSignatures(text: string): string[] {
  const signatures = new Set<string>();

  // Month Day (e.g. "March 15", "Mar 15th")
  const monthDayRegex =
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?\b/gi;
  for (const m of text.matchAll(monthDayRegex)) {
    const mon = MONTH_MAP[m[1].toLowerCase()];
    const day = Number(m[2]);
    if (mon && day >= 1 && day <= 31) {
      signatures.add(`md:${mon}-${day}`);
    }
  }

  // Day Month (e.g. "15 March", "15th of March")
  const dayMonthRegex =
    /\b(\d{1,2})(?:st|nd|rd|th)?(?:\s+of)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi;
  for (const m of text.matchAll(dayMonthRegex)) {
    const mon = MONTH_MAP[m[2].toLowerCase()];
    const day = Number(m[1]);
    if (mon && day >= 1 && day <= 31) {
      signatures.add(`md:${mon}-${day}`);
    }
  }

  // Numeric ISO or slash dates
  const isoRegex = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g;
  for (const m of text.matchAll(isoRegex)) {
    signatures.add(`ymd:${m[1]}-${Number(m[2])}-${Number(m[3])}`);
  }
  const slashRegex = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g;
  for (const m of text.matchAll(slashRegex)) {
    signatures.add(`numdate:${Number(m[1])}-${Number(m[2])}${m[3] ? `-${m[3]}` : ""}`);
  }

  // Bare month name if no month+day already matched for that month
  const bareMonthRegex =
    /\b(january|february|march|april|may|june|july|august|september|october|november|december)\b/gi;
  for (const m of text.matchAll(bareMonthRegex)) {
    const mon = MONTH_MAP[m[1].toLowerCase()];
    if (mon && !Array.from(signatures).some((s) => s.startsWith(`md:${mon}-`))) {
      signatures.add(`month:${mon}`);
    }
  }

  // Weekdays
  const weekdayRegex =
    /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/gi;
  for (const m of text.matchAll(weekdayRegex)) {
    signatures.add(`wd:${m[1].toLowerCase()}`);
  }

  // Relative durations (e.g. "2 weeks" vs "6 weeks")
  const durRegex = /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten)\s+(days?|weeks?|months?)\b/gi;
  for (const m of text.matchAll(durRegex)) {
    const num = parseCountToken(m[1]);
    const unit = singularizeUnit(m[2]);
    if (num) signatures.add(`dur:${num}-${unit}`);
  }

  // Quarters & named milestones
  const qRegex = /\b(q[1-4]|this\s+week|next\s+week|end\s+of\s+(?:the\s+)?month|end\s+of\s+(?:the\s+)?week)\b/gi;
  for (const m of text.matchAll(qRegex)) {
    signatures.add(`rel:${m[1].toLowerCase().replace(/\s+/g, "-")}`);
  }

  return Array.from(signatures);
}

export interface CountSignature {
  unit: string;
  value: number;
}

export function extractCountSignatures(text: string): CountSignature[] {
  const results: CountSignature[] = [];
  const seen = new Set<string>();

  const pattern =
    /\b(\d+|one|single|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:[-\s]+)(pages?|screens?|views?|sections?|skus?|products?|items?|forms?|users?|languages?|revisions?|rounds?)\b/gi;

  for (const m of text.matchAll(pattern)) {
    const value = parseCountToken(m[1]);
    let unit = singularizeUnit(m[2]);
    if (unit === "screen" || unit === "view") unit = "page";
    if (value !== null) {
      const key = `${unit}:${value}`;
      if (!seen.has(key)) {
        seen.add(key);
        results.push({ unit, value });
      }
    }
  }

  return results;
}

export function extractBudgetNumbers(text: string): number[] {
  const values: number[] = [];
  const regex = /(?:[$€£₹]\s*\d[\d,]*(?:\.\d+)?|\b\d[\d,]*(?:\.\d+)?\s*(?:k|usd|inr|eur|gbp)\b)/gi;
  for (const m of text.matchAll(regex)) {
    const raw = m[0].toLowerCase().replace(/[$€£₹,\s]/g, "");
    const isK = raw.endsWith("k");
    const numPart = parseFloat(raw.replace(/[a-z]/g, ""));
    if (Number.isFinite(numPart) && numPart > 0) {
      values.push(isK ? numPart * 1000 : numPart);
    }
  }
  return values;
}

const KNOWN_PAGE_KEYWORDS = new Set([
  "home",
  "homepage",
  "about",
  "menu",
  "contact",
  "services",
  "pricing",
  "team",
  "insurance",
  "blog",
  "faq",
  "faqs",
  "portfolio",
  "work",
  "gallery",
  "press",
  "shop",
  "store",
  "checkout",
  "login",
  "signup",
  "events",
  "catering",
  "booking",
  "process",
  "careers",
  "testimonials",
  "reviews",
]);

const STOP_SEGMENTS = new Set([
  "pages",
  "page",
  "screens",
  "screen",
  "views",
  "view",
  "sections",
  "section",
  "only",
  "just",
  "with",
  "and",
  "or",
  "the",
  "a",
  "an",
  "for",
  "our",
  "need",
  "include",
  "including",
]);

/**
 * Extracts normalized page names from a quote describing one or more pages.
 */
export function extractPageNames(text: string): string[] {
  const cleaned = text
    .replace(/^pages?\s*:\s*/i, "")
    .replace(/[()]/g, " ")
    .replace(/\b(?:pages?|screens?|views?)\b/gi, " ");

  const rawParts = cleaned.split(/,|&|\band\b|\+|\/|\n/gi);
  const pages = new Set<string>();

  for (const part of rawParts) {
    const tokens = part
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .split(/\s+/)
      .filter((t) => t && !STOP_SEGMENTS.has(t));

    if (tokens.length === 0) continue;

    // Ignore pure counts like "5"
    if (tokens.length === 1 && /^\d+$/.test(tokens[0])) continue;

    const joined = tokens.join(" ");
    const hasKnownKeyword = tokens.some((t) => KNOWN_PAGE_KEYWORDS.has(t));
    if (hasKnownKeyword || rawParts.length >= 2) {
      if (joined.length >= 2 && joined.length <= 32) {
        pages.add(joined);
      }
    }
  }

  return Array.from(pages);
}

const RESTRICTIVE_PAGE_REGEX = /\b(only|just|single[\s-]page|one[\s-]page|pages?\s*:)\b/i;
const ADDITIVE_PAGE_REGEX = /\b(also|add|plus|extra|another|additional)\b/i;

function isDisjoint(a: string[], b: string[]): boolean {
  if (a.length === 0 || b.length === 0) return false;
  const setB = new Set(b);
  return !a.some((item) => setB.has(item));
}

function sameSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  const setB = new Set(b);
  return a.every((x) => setB.has(x));
}

/**
 * Detects deterministic contradictions across items:
 * 1. Conflicting dates (different date signatures across deadline quotes)
 * 2. Conflicting counts (different numeric counts for the same unit across quotes, or different budgets)
 * 3. Conflicting page lists (stated page count < listed pages, restrictive list vs extras, or competing multi-page lists)
 */
export function detectContradictions(
  items: BriefItem[],
  messages: ClientMessage[] = []
): ContradictionConflict[] {
  const candidates = items.filter(
    (item) =>
      item.status !== "missing" &&
      item.quote !== null &&
      item.note !== "Possible exclusion: confirm"
  );

  const conflicts: ContradictionConflict[] = [];
  const seenPairs = new Set<string>();

  function getMsgLabel(item: BriefItem): string {
    if (item.messageLabel) return item.messageLabel;
    if (item.messageId) {
      const m = messages.find((msg) => msg.id === item.messageId);
      if (m) return m.label;
    }
    return "Original request";
  }

  function addConflict(
    kind: ContradictionConflict["kind"],
    slot: SlotId,
    a: BriefItem,
    b: BriefItem,
    summary: string,
    overrideRightQuote?: string,
    extraIds: string[] = []
  ) {
    const pairKey = [kind, a.id, b.id, ...extraIds].sort().join("|");
    if (seenPairs.has(pairKey)) return;
    seenPairs.add(pairKey);

    conflicts.push({
      id: `conflict-${conflicts.length + 1}-${a.id}-${b.id}`,
      kind,
      slot,
      itemIds: Array.from(new Set([a.id, b.id, ...extraIds])),
      quotes: [a.quote ?? a.text, overrideRightQuote ?? b.quote ?? b.text],
      messageLabels: [getMsgLabel(a), getMsgLabel(b)],
      summary,
    });
  }

  // 1. Conflicting dates in deadline items
  const deadlineItems = candidates.filter((i) => i.slot === "deadline");
  for (let i = 0; i < deadlineItems.length; i += 1) {
    for (let j = i + 1; j < deadlineItems.length; j += 1) {
      const a = deadlineItems[i];
      const b = deadlineItems[j];
      const datesA = extractDateSignatures(a.quote ?? a.text);
      const datesB = extractDateSignatures(b.quote ?? b.text);
      if (isDisjoint(datesA, datesB)) {
        addConflict(
          "date",
          "deadline",
          a,
          b,
          `Conflicting dates: "${a.quote}" vs "${b.quote}"`
        );
      }
    }
  }

  // 2. Conflicting counts across items in the same slot (and page counts across goal + pages)
  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const a = candidates[i];
      const b = candidates[j];

      const sharePageFamily =
        (a.slot === "goal" || a.slot === "pages") &&
        (b.slot === "goal" || b.slot === "pages");

      if (a.slot === b.slot || sharePageFamily) {
        const countsA = extractCountSignatures(a.quote ?? a.text);
        const countsB = extractCountSignatures(b.quote ?? b.text);

        for (const ca of countsA) {
          for (const cb of countsB) {
            if (ca.unit === cb.unit && ca.value !== cb.value) {
              addConflict(
                "count",
                a.slot === "pages" || b.slot === "pages" ? "pages" : a.slot,
                a,
                b,
                `Conflicting ${ca.unit} counts: "${a.quote}" vs "${b.quote}"`
              );
            }
          }
        }
      }

      // Conflicting budget numbers across separate budget quotes
      if (a.slot === "budget" && b.slot === "budget") {
        const numsA = extractBudgetNumbers(a.quote ?? a.text);
        const numsB = extractBudgetNumbers(b.quote ?? b.text);
        if (
          numsA.length > 0 &&
          numsB.length > 0 &&
          !numsA.some((x) => numsB.includes(x))
        ) {
          addConflict(
            "count",
            "budget",
            a,
            b,
            `Conflicting budget amounts: "${a.quote}" vs "${b.quote}"`
          );
        }
      }
    }
  }

  // 3. Conflicting page lists & page count vs named page list
  const pageRelated = candidates.filter(
    (i) => i.slot === "pages" || i.slot === "goal"
  );
  const pageOnly = candidates.filter((i) => i.slot === "pages");

  // 3a. Stated page count < named page list size
  const allPageNamesSet = new Set<string>();
  for (const item of pageOnly) {
    for (const p of extractPageNames(item.quote ?? item.text)) {
      allPageNamesSet.add(p);
    }
  }

  for (const countItem of pageRelated) {
    const counts = extractCountSignatures(countItem.quote ?? countItem.text).filter(
      (c) => c.unit === "page"
    );
    if (counts.length === 0) continue;

    const statedCount = counts[0].value;
    let matchedSingleList = false;

    for (const listItem of pageOnly) {
      if (listItem.id === countItem.id) continue;
      const listNames = extractPageNames(listItem.quote ?? listItem.text);
      if (listNames.length >= 2 && listNames.length > statedCount) {
        matchedSingleList = true;
        addConflict(
          "page_list",
          "pages",
          countItem,
          listItem,
          `Conflicting page count and list: "${countItem.quote}" vs "${listItem.quote}"`
        );
      }
    }

    if (!matchedSingleList && allPageNamesSet.size > statedCount) {
      const otherPages = pageOnly.filter(
        (item) =>
          item.id !== countItem.id &&
          extractPageNames(item.quote ?? item.text).length > 0
      );
      if (otherPages.length > 0) {
        const combinedQuote = otherPages
          .map((item) => item.quote ?? item.text)
          .join(", ");
        addConflict(
          "page_list",
          "pages",
          countItem,
          otherPages[0],
          `Conflicting page count and list: "${countItem.quote}" vs "${combinedQuote}"`,
          combinedQuote,
          otherPages.map((item) => item.id)
        );
      }
    }
  }

  // 3b. Competing page lists in `pages`
  for (let i = 0; i < pageOnly.length; i += 1) {
    for (let j = i + 1; j < pageOnly.length; j += 1) {
      const a = pageOnly[i];
      const b = pageOnly[j];
      const textA = a.quote ?? a.text;
      const textB = b.quote ?? b.text;
      const listA = extractPageNames(textA);
      const listB = extractPageNames(textB);
      if (listA.length === 0 || listB.length === 0) continue;
      if (sameSet(listA, listB)) continue;

      const msgTextA =
        messages.find((m) => m.id === a.messageId)?.rawText ?? textA;
      const msgTextB =
        messages.find((m) => m.id === b.messageId)?.rawText ?? textB;

      const aIsRestrictive = RESTRICTIVE_PAGE_REGEX.test(msgTextA) || listA.length >= 2;
      const bIsRestrictive = RESTRICTIVE_PAGE_REGEX.test(msgTextB) || listB.length >= 2;
      const bIsAdditive =
        ADDITIVE_PAGE_REGEX.test(textB) ||
        (listB.length === 1 && !RESTRICTIVE_PAGE_REGEX.test(msgTextB));

      if (
        (RESTRICTIVE_PAGE_REGEX.test(textA) && listB.length >= 1) ||
        (RESTRICTIVE_PAGE_REGEX.test(textB) && listA.length >= 1) ||
        (aIsRestrictive && bIsRestrictive && !bIsAdditive)
      ) {
        addConflict(
          "page_list",
          "pages",
          a,
          b,
          `Conflicting page lists: "${a.quote}" vs "${b.quote}"`
        );
      }
    }
  }

  return conflicts;
}

/**
 * Applies contradiction detection across items: any item involved in a detected
 * contradiction is marked `unclear` with a summary showing both quotes.
 */
export function applyContradictionChecks(
  items: BriefItem[],
  messages: ClientMessage[] = []
): { items: BriefItem[]; contradictions: ContradictionConflict[] } {
  const contradictions = detectContradictions(items, messages);
  if (contradictions.length === 0) {
    return { items, contradictions: [] };
  }

  const summaryByItemId = new Map<string, string>();
  for (const c of contradictions) {
    for (const id of c.itemIds) {
      if (!summaryByItemId.has(id)) {
        summaryByItemId.set(id, c.summary);
      }
    }
  }

  const updated = items.map((item) => {
    const conflictSummary = summaryByItemId.get(item.id);
    if (!conflictSummary) return item;
    return {
      ...item,
      status: "unclear" as const,
      note: conflictSummary,
    };
  });

  return { items: updated, contradictions };
}
