import { describe, expect, it } from "vitest";
import { redactPII } from "../redact";
import { verifyQuote } from "../verifier";
import { buildItemsFromAI, buildItemsRulesOnly } from "../rules";
import { generateBriefSections } from "../brief";
import { generateRankedQuestions } from "../questions";
import { loadSavedSession, saveSession } from "../storage";
import { MAX_INPUT_CHARS } from "../types";

describe("reliability and edge cases", () => {
  it("handles emoji around and inside verified quotes cleanly", () => {
    const text = "🚀 Need a bakery site 🥐 with online ordering ASAP!";
    const match = verifyQuote(text, "bakery site");
    expect(match).not.toBeNull();
    expect(text.slice(match!.start, match!.end)).toBe("bakery site");

    const withEmoji = verifyQuote(text, "bakery site 🥐");
    expect(withEmoji).not.toBeNull();
    expect(withEmoji?.quote).toBe("bakery site 🥐");
  });

  it("enforces whole-word boundaries on Hindi text", () => {
    const text = "हमें एक वेबसाइट चाहिए और मेनू पेज भी।";
    expect(verifyQuote(text, "वेबसाइट")).not.toBeNull();
    expect(verifyQuote(text, "वेब")).toBeNull();
    expect(verifyQuote(text, "मेनू पेज")).not.toBeNull();
  });

  it("treats HTML tags as plain literal strings without crashing", () => {
    const text =
      'Need <script>alert("xss")</script> a <b>landing page</b> with pricing.';
    const match = verifyQuote(text, "<b>landing page</b>");
    expect(match).not.toBeNull();
    expect(match?.quote).toBe("<b>landing page</b>");
  });

  it("marks all core slots Missing when message has no requirements", () => {
    const text = "Hey there! Hope your week is going well. Let us catch up later.";
    const items = buildItemsFromAI(text, []);
    expect(items.filter((i) => i.status === "confirmed")).toHaveLength(0);
    expect(items.filter((i) => i.status === "missing")).toHaveLength(9);
  });

  it("marks unclear constraints as To be confirmed in generated brief", () => {
    const text = "Build a landing page. We don't want WordPress.";
    const items = buildItemsFromAI(text, [
      { slot: "goal", quote: "landing page" },
      { slot: "constraints", quote: "WordPress" },
    ]);
    const constraint = items.find((i) => i.slot === "constraints");
    expect(constraint?.status).toBe("unclear");
    expect(constraint?.note).toBe("Possible exclusion: confirm");

    const brief = generateBriefSections(items);
    const constraintLine = brief
      .find((s) => s.title === "Constraints & budget")
      ?.lines.find((l) => l.label === "Constraints");
    expect(constraintLine?.value).toBe("To be confirmed");

    const questions = generateRankedQuestions(items, text);
    expect(
      questions.slice(0, 5).some((q) => q.question.includes("WordPress"))
    ).toBe(true);
  });

  it("handles max length 4,000-char text in redaction, rules, and verification", () => {
    const prefix = "Contact test@example.com or +1 555-333-4444. ";
    const body = "Need a modern website for our studio. ".repeat(120);
    const huge = (prefix + body).slice(0, MAX_INPUT_CHARS);
    const redacted = redactPII(huge);
    expect(redacted.maskedText.length).toBe(huge.length);
    const rulesItems = buildItemsRulesOnly(redacted.maskedText);
    expect(rulesItems.some((i) => i.status === "unclear")).toBe(true);
    expect(rulesItems.some((i) => i.status === "confirmed")).toBe(false);
  });

  it("handles corrupted or unavailable localStorage safely", () => {
    expect(loadSavedSession()).toBeNull();

    const originalWindow = (globalThis as { window?: unknown }).window;
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: {
        localStorage: {
          getItem: () => "{corrupted-json",
          setItem: () => {
            throw new Error("QuotaExceededError");
          },
          removeItem: () => {},
        },
      },
    });

    try {
      expect(loadSavedSession()).toBeNull();
      expect(
        saveSession({
          rawInput: "hi",
          maskedInput: "hi",
          mode: "rules-only",
          items: [],
          updatedAt: new Date().toISOString(),
        })
      ).toBe(false);
    } finally {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: originalWindow,
      });
    }
  });
});
