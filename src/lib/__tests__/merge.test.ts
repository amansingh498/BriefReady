import { describe, expect, it } from "vitest";
import { GOLDEN_EXAMPLE_TEXT, getSavedExampleItems } from "../example";
import { buildItemsFromAI, buildItemsRulesOnly } from "../rules";
import { redactPII } from "../redact";
import { generateBriefSections } from "../brief";
import { generateRankedQuestions } from "../questions";
import { isDuplicateMessageText, mergeReplyIntoSession } from "../merge";
import { ClientMessage } from "../types";

describe("client reply merge", () => {
  const originalMsg: ClientMessage = {
    id: "msg-1",
    label: "Original request",
    rawText: GOLDEN_EXAMPLE_TEXT,
    maskedText: GOLDEN_EXAMPLE_TEXT,
    createdAt: "2027-01-01T12:00:00Z",
  };

  it("merges verified reply quotes, promotes Unclear/Missing, tracks history, and updates brief/questions", () => {
    const initialItems = getSavedExampleItems();
    const replyText =
      "Target launch is March 20. Budget is $2,500. We also need an About page and I will write the text copy.";
    const replyItems = buildItemsFromAI(replyText, [
      { slot: "deadline", quote: "March 20" },
      { slot: "budget", quote: "$2,500" },
      { slot: "pages", quote: "About page" },
      { slot: "responsibilities", quote: "I will write the text copy" },
    ]);

    const replyMsg: ClientMessage = {
      id: "msg-2",
      label: "Reply 1",
      rawText: replyText,
      maskedText: redactPII(replyText).maskedText,
      createdAt: "2027-01-01T12:05:00Z",
    };

    const merged = mergeReplyIntoSession({
      existingItems: initialItems,
      existingMessages: [originalMsg],
      existingHistory: [],
      replyItems,
      replyMessage: replyMsg,
    });

    expect(merged.messages).toHaveLength(2);
    expect(merged.newChanges.length).toBe(4);

    const deadlineItem = merged.items.find((i) => i.slot === "deadline");
    expect(deadlineItem?.status).toBe("confirmed");
    expect(deadlineItem?.quote).toBe("March 20");
    expect(deadlineItem?.messageLabel).toBe("Reply 1");

    const budgetItem = merged.items.find((i) => i.slot === "budget");
    expect(budgetItem?.status).toBe("confirmed");
    expect(budgetItem?.quote).toBe("$2,500");
    expect(budgetItem?.messageLabel).toBe("Reply 1");

    const pageItems = merged.items.filter(
      (i) => i.slot === "pages" && i.status === "confirmed"
    );
    expect(pageItems.map((p) => p.quote)).toEqual([
      "a menu page",
      "About page",
    ]);

    const brief = generateBriefSections(merged.items);
    const budgetLine = brief
      .find((s) => s.title === "Constraints & budget")
      ?.lines.find((l) => l.label === "Budget");
    expect(budgetLine?.value).toBe("$2,500");

    const questions = generateRankedQuestions(
      merged.items,
      `${GOLDEN_EXAMPLE_TEXT}\n${replyText}`
    );
    expect(questions.some((q) => q.slot === "budget")).toBe(false);
    expect(questions.some((q) => q.slot === "deadline")).toBe(false);

    // Undo restores exact prior state
    expect(merged.undoSnapshot.previousItems).toEqual(initialItems);
    expect(merged.undoSnapshot.previousMessages).toEqual([originalMsg]);
    expect(merged.undoSnapshot.previousHistory).toEqual([]);
  });

  it("masks PII in replies and detects duplicate repeat reply submissions", () => {
    const replyWithPII =
      "Email ops@bakery.com or call +1 555-888-9999. Launch March 20.";
    const redacted = redactPII(replyWithPII);
    expect(redacted.emailCount).toBe(1);
    expect(redacted.phoneCount).toBe(1);
    expect(redacted.maskedText.length).toBe(replyWithPII.length);

    expect(isDuplicateMessageText([originalMsg], `  ${GOLDEN_EXAMPLE_TEXT}  `)).toBe(
      true
    );
    expect(isDuplicateMessageText([originalMsg], replyWithPII)).toBe(false);
  });

  it("handles rules-only reply fallback without auto-confirming anything", () => {
    const initialItems = getSavedExampleItems();
    const replyText = "We might need a simple newsletter too.";
    const rulesItems = buildItemsRulesOnly(replyText);

    const merged = mergeReplyIntoSession({
      existingItems: initialItems,
      existingMessages: [originalMsg],
      existingHistory: [],
      replyItems: rulesItems,
      replyMessage: {
        id: "msg-2",
        label: "Reply 1",
        rawText: replyText,
        maskedText: replyText,
        createdAt: "2027-01-01T12:10:00Z",
      },
    });

    const newlyConfirmed = merged.items.filter(
      (i) => i.messageId === "msg-2" && i.status === "confirmed"
    );
    expect(newlyConfirmed).toHaveLength(0);
    const simpleItem = merged.items.find(
      (i) => i.messageId === "msg-2" && i.quote === "simple"
    );
    expect(simpleItem?.status).toBe("unclear");
    expect(simpleItem?.messageLabel).toBe("Reply 1");
  });

  it("handles reply with no new requirements gracefully without duplicating items", () => {
    const initialItems = getSavedExampleItems();
    const replyText = "Sounds great, thanks!";
    const replyItems = buildItemsFromAI(replyText, []);

    const merged = mergeReplyIntoSession({
      existingItems: initialItems,
      existingMessages: [originalMsg],
      existingHistory: [],
      replyItems,
      replyMessage: {
        id: "msg-2",
        label: "Reply 1",
        rawText: replyText,
        maskedText: replyText,
        createdAt: "2027-01-01T12:12:00Z",
      },
    });

    expect(merged.newChanges).toHaveLength(0);
    expect(merged.items.length).toBe(initialItems.length);
  });
});
