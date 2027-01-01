import { describe, expect, it } from "vitest";
import { buildItemsFromAI } from "../rules";
import { mergeReplyIntoSession } from "../merge";
import { generateBriefSections } from "../brief";
import { generateRankedQuestions } from "../questions";
import {
  applyContradictionChecks,
  detectContradictions,
  extractCountSignatures,
  extractDateSignatures,
  extractPageNames,
} from "../contradictions";
import { ClientMessage } from "../types";

describe("contradiction detector", () => {
  it("flags conflicting dates across original request and reply, marks both Unclear, and shows To be confirmed", () => {
    const msg1: ClientMessage = {
      id: "msg-1",
      label: "Original request",
      rawText: "We need a bakery website live by March 10.",
      maskedText: "We need a bakery website live by March 10.",
      createdAt: "2027-01-01T10:00:00Z",
    };
    const msg2: ClientMessage = {
      id: "msg-2",
      label: "Reply 1",
      rawText: "Actually launch on April 5.",
      maskedText: "Actually launch on April 5.",
      createdAt: "2027-01-01T10:05:00Z",
    };

    const initial = buildItemsFromAI(msg1.rawText, [
      { slot: "goal", quote: "bakery website" },
      { slot: "deadline", quote: "March 10" },
    ]).map((i) =>
      i.status === "missing"
        ? i
        : { ...i, messageId: "msg-1", messageLabel: "Original request" }
    );

    const replyItems = buildItemsFromAI(msg2.rawText, [
      { slot: "deadline", quote: "April 5" },
    ]);

    const merged = mergeReplyIntoSession({
      existingItems: initial,
      existingMessages: [msg1],
      existingHistory: [],
      replyItems,
      replyMessage: msg2,
    });

    const { items, contradictions } = applyContradictionChecks(
      merged.items,
      merged.messages
    );
    expect(contradictions).toHaveLength(1);
    expect(contradictions[0].kind).toBe("date");
    expect(contradictions[0].quotes).toEqual(["March 10", "April 5"]);

    const deadlines = items.filter((i) => i.slot === "deadline");
    expect(deadlines).toHaveLength(2);
    expect(deadlines.every((d) => d.status === "unclear")).toBe(true);
    expect(deadlines[0].note).toContain("March 10");
    expect(deadlines[0].note).toContain("April 5");

    const brief = generateBriefSections(items);
    const timeline = brief
      .find((s) => s.title === "Dates")
      ?.lines.find((l) => l.label === "Target timeline");
    expect(timeline?.value).toBe("To be confirmed");

    const questions = generateRankedQuestions(items, `${msg1.rawText}\n${msg2.rawText}`, contradictions);
    expect(questions[0].question).toContain("March 10");
    expect(questions[0].question).toContain("April 5");
  });

  it("flags conflicting counts and page count vs page list mismatch", () => {
    const text =
      "Build a 3-page site for our studio. Pages: Home, About, Services, Pricing, Contact.";
    const baseItems = buildItemsFromAI(text, [
      { slot: "goal", quote: "3-page site for our studio" },
      {
        slot: "pages",
        quote: "Pages: Home, About, Services, Pricing, Contact",
      },
    ]);

    const { items, contradictions } = applyContradictionChecks(baseItems);
    expect(contradictions.length).toBeGreaterThanOrEqual(1);
    expect(contradictions.some((c) => c.kind === "page_list")).toBe(true);

    const goalItem = items.find((i) => i.slot === "goal");
    const pagesItem = items.find((i) => i.slot === "pages");
    expect(goalItem?.status).toBe("unclear");
    expect(pagesItem?.status).toBe("unclear");

    const splitText =
      "Build a 3-page site. Pages: Home, About, Menu, Catering, Contact.";
    const splitItems = buildItemsFromAI(splitText, [
      { slot: "goal", quote: "3-page site" },
      { slot: "pages", quote: "Home" },
      { slot: "pages", quote: "About" },
      { slot: "pages", quote: "Menu" },
      { slot: "pages", quote: "Catering" },
      { slot: "pages", quote: "Contact" },
    ]);
    const splitCheck = applyContradictionChecks(splitItems);
    expect(splitCheck.contradictions).toHaveLength(1);
    expect(splitCheck.contradictions[0].quotes[1]).toContain("Home, About");
  });

  it("flags competing multi-page lists while NOT flagging additive single pages", () => {
    const competing = buildItemsFromAI(
      "Pages: Home, Menu, Contact. Actually Pages: Home, About, Shop, FAQ.",
      [
        { slot: "pages", quote: "Pages: Home, Menu, Contact" },
        { slot: "pages", quote: "Pages: Home, About, Shop, FAQ" },
      ]
    );
    const conflicts1 = detectContradictions(competing);
    expect(conflicts1).toHaveLength(1);
    expect(conflicts1[0].kind).toBe("page_list");

    const additive = buildItemsFromAI(
      "We need a menu page. Also add a Catering page.",
      [
        { slot: "pages", quote: "menu page" },
        { slot: "pages", quote: "Catering page" },
      ]
    );
    const conflicts2 = detectContradictions(additive);
    expect(conflicts2).toHaveLength(0);
  });

  it("flags conflicting numeric counts and budget amounts, while keeping matching counts clear", () => {
    const conflictingCounts = buildItemsFromAI(
      "We need 5 pages on the site. Total is 8 pages.",
      [
        { slot: "pages", quote: "5 pages" },
        { slot: "pages", quote: "8 pages" },
      ]
    );
    expect(detectContradictions(conflictingCounts)).toHaveLength(1);

    const matchingCountAndList = buildItemsFromAI(
      "5-page dentist website (Home, Services, Team, Insurance, Contact).",
      [
        { slot: "goal", quote: "5-page dentist website" },
        { slot: "pages", quote: "Home, Services, Team, Insurance, Contact" },
      ]
    );
    expect(detectContradictions(matchingCountAndList)).toHaveLength(0);

    const conflictingBudgets = buildItemsFromAI(
      "Budget is $1,500. Cap is $3,000.",
      [
        { slot: "budget", quote: "$1,500" },
        { slot: "budget", quote: "$3,000" },
      ]
    );
    expect(detectContradictions(conflictingBudgets)).toHaveLength(1);
  });

  it("extracts signatures safely on bad/empty input and repeated calls", () => {
    expect(extractDateSignatures("")).toEqual([]);
    expect(extractCountSignatures("no numbers here")).toEqual([]);
    expect(extractPageNames("")).toEqual([]);
    expect(detectContradictions([])).toEqual([]);

    const items = buildItemsFromAI("Launch March 10 and March 25.", [
      { slot: "deadline", quote: "March 10" },
      { slot: "deadline", quote: "March 25" },
    ]);
    const r1 = applyContradictionChecks(items);
    const r2 = applyContradictionChecks(r1.items);
    expect(r2.contradictions).toHaveLength(1);
    expect(r2.items).toEqual(r1.items);
  });
});
