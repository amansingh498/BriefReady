export interface RedactionResult {
  maskedText: string;
  emailCount: number;
  phoneCount: number;
}

/**
 * Generates a placeholder of the exact same length as the matched PII token
 * so character indices in maskedText align 1:1 with the original input.
 */
function makeSameLengthPlaceholder(kind: "email" | "phone", length: number): string {
  if (length <= 0) return "";
  if (length < 6) {
    return "*".repeat(length);
  }
  if (length === 6) {
    return kind === "email" ? "[mail]" : "[tel*]";
  }
  const tag = `[${kind}`;
  const stars = "*".repeat(length - tag.length - 1);
  return `${tag}${stars}]`;
}

// Standard email pattern
const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// Phone pattern: requires either a leading +, or separator-grouped digits, or 10-13 bare digits
// not preceded by currency symbols or decimal numbers.
const PHONE_REGEX =
  /(?<![\p{Sc}\d.,/])(?:\+\d{1,3}[\s.-]?(?:\(\d{1,4}\)[\s.-]?)?(?:\d[\s.-]?){6,12}\d|\(\d{2,4}\)[\s.-]?\d{3,4}[\s.-]?\d{3,4}|\d{3,5}[\s.-]\d{3,4}[\s.-]\d{3,4}|\d{10,13})(?!\d)/gu;

/**
 * Masks email addresses and phone numbers in the browser using same-length placeholders.
 */
export function redactPII(input: string): RedactionResult {
  if (!input) {
    return { maskedText: "", emailCount: 0, phoneCount: 0 };
  }

  let emailCount = 0;
  let phoneCount = 0;

  // Mask emails first so numbers inside emails aren't double-counted as phones
  let masked = input.replace(EMAIL_REGEX, (match) => {
    emailCount += 1;
    return makeSameLengthPlaceholder("email", match.length);
  });

  // Mask phone numbers while avoiding dates like YYYY-MM-DD or YYYY/MM/DD
  masked = masked.replace(PHONE_REGEX, (match) => {
    if (/^\d{4}[-.]\d{2}[-.]\d{2}$/.test(match)) {
      return match;
    }
    const digitCount = (match.match(/\d/g) ?? []).length;
    if (digitCount < 7 || digitCount > 15) {
      return match;
    }
    phoneCount += 1;
    return makeSameLengthPlaceholder("phone", match.length);
  });

  return { maskedText: masked, emailCount, phoneCount };
}
