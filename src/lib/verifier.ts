export interface VerifiedSpan {
  quote: string;
  start: number;
  end: number;
}

const WORD_CHAR_REGEX = /[\p{L}\p{M}\p{N}_]/u;
const HAS_ALNUM_REGEX = /[\p{L}\p{N}]/u;

function isWordChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return WORD_CHAR_REGEX.test(ch);
}

function getCodePointBefore(text: string, index: number): string | undefined {
  if (index <= 0) return undefined;
  const chars = Array.from(text.slice(0, index));
  return chars[chars.length - 1];
}

function getCodePointAt(text: string, index: number): string | undefined {
  if (index >= text.length) return undefined;
  const cp = text.codePointAt(index);
  return cp !== undefined ? String.fromCodePoint(cp) : undefined;
}

interface NormalizedSource {
  norm: string;
  origStarts: number[];
  origEnds: number[];
}

/**
 * Collapses whitespace runs in source text to single spaces while preserving
 * exact start/end character offsets back into the original string.
 */
function normalizeWithOffsets(text: string): NormalizedSource {
  let norm = "";
  const origStarts: number[] = [];
  const origEnds: number[] = [];

  let i = 0;
  while (i < text.length) {
    if (/\s/.test(text[i])) {
      const wsStart = i;
      while (i < text.length && /\s/.test(text[i])) {
        i += 1;
      }
      // Trim leading/trailing normalized whitespace by skipping leading space
      if (norm.length > 0 && i < text.length) {
        norm += " ";
        origStarts.push(wsStart);
        origEnds.push(i);
      }
    } else {
      norm += text[i];
      origStarts.push(i);
      origEnds.push(i + 1);
      i += 1;
    }
  }

  return { norm, origStarts, origEnds };
}

function normalizeQuote(quote: string): string {
  return quote.trim().replace(/\s+/g, " ");
}

/**
 * Finds all verified occurrences of `rawQuote` inside `sourceText`,
 * ignoring case and whitespace length only, and enforcing word boundaries.
 */
export function findAllVerifiedQuotes(
  sourceText: string,
  rawQuote: string
): VerifiedSpan[] {
  if (!sourceText || !rawQuote) return [];

  const normQuote = normalizeQuote(rawQuote);
  if (!normQuote || !HAS_ALNUM_REGEX.test(normQuote)) {
    return [];
  }

  const { norm, origStarts, origEnds } = normalizeWithOffsets(sourceText);
  if (!norm) return [];

  const hay = norm.toLowerCase();
  const needle = normQuote.toLowerCase();
  const results: VerifiedSpan[] = [];

  let searchFrom = 0;
  while (searchFrom <= hay.length - needle.length) {
    const idx = hay.indexOf(needle, searchFrom);
    if (idx === -1) break;

    const start = origStarts[idx];
    const end = origEnds[idx + needle.length - 1];
    const matched = sourceText.slice(start, end);

    const firstChar = getCodePointAt(matched, 0);
    const lastChar = getCodePointBefore(matched, matched.length);
    const charBefore = getCodePointBefore(sourceText, start);
    const charAfter = getCodePointAt(sourceText, end);

    const leftOk = !isWordChar(firstChar) || !isWordChar(charBefore);
    const rightOk = !isWordChar(lastChar) || !isWordChar(charAfter);

    if (leftOk && rightOk) {
      results.push({ quote: matched, start, end });
    }

    searchFrom = idx + 1;
  }

  return results;
}

/**
 * Verifies a single quote in `sourceText`, returning its exact original slice and
 * character positions, or null if verification fails.
 */
export function verifyQuote(
  sourceText: string,
  rawQuote: string
): VerifiedSpan | null {
  const matches = findAllVerifiedQuotes(sourceText, rawQuote);
  return matches.length > 0 ? matches[0] : null;
}
