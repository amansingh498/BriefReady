import { describe, expect, it } from "vitest";
import { redactPII } from "../redact";
import { verifyQuote } from "../verifier";
import { buildItemsFromAI, buildItemsRulesOnly, evaluateQuoteStatus } from "../rules";
import { generateBriefSections } from "../brief";
import { generateRankedQuestions } from "../questions";
import { GOLDEN_EXAMPLE_TEXT, getSavedExampleItems } from "../example";

describe("redactPII", () => {
  it("masks emails and phone numbers with exact same-length placeholders", () => {
    const input =
      "Email me at baker@sunnybakery.com or call +1 (555) 234-5678 about $5,000 before 2027-01-10.";
    const res = redactPII(input);
    expect(res.maskedText.length).toBe(input.length);
    expect(res.emailCount).toBe(1);
    expect(res.phoneCount).toBe(1);
    expect(res.maskedText).not.toContain("baker@sunnybakery.com");
    expect(res.maskedText).not.toContain("555");
    expect(res.maskedText).toContain("$5,000");
    expect(res.maskedText).toContain("2027-01-10");
  });
});

describe("verifyQuote", () => {
  it("verifies exact quotes ignoring case and spacing only, on word boundaries", () => {
    const source = "Hi, we need a   website\nfor our bakery with a menu page.";
    const match = verifyQuote(source, "Website for our bakery");
    expect(match).not.toBeNull();
    expect(match?.quote).toBe("website\nfor our bakery");
    expect(source.slice(match!.start, match!.end)).toBe("website\nfor our bakery");
  });

  it("rejects partial-word matches and hallucinated quotes", () => {
    const source = "We need a bakery website with menus.";
    expect(verifyQuote(source, "bake")).toBeNull();
    expect(verifyQuote(source, "menu")).toBeNull();
    expect(verifyQuote(source, "e-commerce store")).toBeNull();
  });

  it("handles Unicode / Hindi text cleanly", () => {
    const source = "हमें अपनी दुकान के लिए एक वेबसाइट चाहिए।";
    const match = verifyQuote(source, "एक वेबसाइट");
    expect(match).not.toBeNull();
    expect(match?.quote).toBe("एक वेबसाइट");
  });
});

describe("status rules engine", () => {
  it("marks hedged and negated sentences as Unclear, adding exclusion note for negation", () => {
    const text =
      "We might want a gallery. We don't need a blog. Build an online store without user accounts.";
    const galleryStart = text.indexOf("a gallery");
    const galleryEval = evaluateQuoteStatus(
      text,
      "a gallery",
      galleryStart,
      galleryStart + "a gallery".length
    );
    expect(galleryEval.status).toBe("unclear");
    expect(galleryEval.note).not.toBe("Possible exclusion: confirm");

    const blogStart = text.indexOf("a blog");
    const blogEval = evaluateQuoteStatus(
      text,
      "a blog",
      blogStart,
      blogStart + "a blog".length
    );
    expect(blogEval.status).toBe("unclear");
    expect(blogEval.note).toBe("Possible exclusion: confirm");

    const accStart = text.indexOf("user accounts");
    const accEval = evaluateQuoteStatus(
      text,
      "user accounts",
      accStart,
      accStart + "user accounts".length
    );
    expect(accEval.status).toBe("unclear");
    expect(accEval.note).toBe("Possible exclusion: confirm");
  });

  it("marks vague words as Unclear and never auto-confirms in rules-only mode", () => {
    const items = buildItemsRulesOnly(GOLDEN_EXAMPLE_TEXT);
    const confirmed = items.filter((i) => i.status === "confirmed");
    const unclear = items.filter((i) => i.status === "unclear");
    expect(confirmed.length).toBe(0);
    expect(unclear.map((u) => u.quote?.toLowerCase())).toContain("modern");
    expect(unclear.map((u) => u.quote?.toLowerCase())).toContain("asap");
  });

  it("keeps constraints optional (never marked Missing)", () => {
    const items = buildItemsFromAI("Need a simple landing page.", [
      { slot: "goal", quote: "landing page" },
    ]);
    const constraintMissing = items.filter(
      (i) => i.slot === "constraints" && i.status === "missing"
    );
    expect(constraintMissing.length).toBe(0);
  });

  it("satisfies responsibilities from content ownership statements generally and keeps missing when no owner stated", () => {
    const withOwner = buildItemsFromAI(
      "Need a studio website. I will provide the branding assets.",
      [
        { slot: "goal", quote: "studio website" },
        { slot: "content", quote: "I will provide the branding assets" },
      ]
    );
    expect(
      withOwner.some(
        (i) => i.slot === "responsibilities" && i.status === "missing"
      )
    ).toBe(false);

    const withoutOwner = buildItemsFromAI(
      "Need a studio website with a photo gallery.",
      [
        { slot: "goal", quote: "studio website" },
        { slot: "content", quote: "photo gallery" },
      ]
    );
    expect(
      withoutOwner.some(
        (i) => i.slot === "responsibilities" && i.status === "missing"
      )
    ).toBe(true);

    const respFirst = buildItemsFromAI(
      "Need a bakery website. We'll send the photos.",
      [
        { slot: "goal", quote: "bakery website" },
        { slot: "responsibilities", quote: "We'll send the photos" },
      ]
    );
    expect(
      respFirst.some((i) => i.slot === "content" && i.status === "missing")
    ).toBe(false);
    const respQuestions = generateRankedQuestions(
      respFirst,
      "Need a bakery website. We'll send the photos."
    );
    expect(
      respQuestions
        .slice(0, 5)
        .some((q) => q.question.toLowerCase().includes("who writes the text"))
    ).toBe(true);
  });
});

describe("golden test brief and question ranking", () => {
  it("matches golden test expectations for confirmed, unclear, brief, and top questions", () => {
    const items = getSavedExampleItems();
    const confirmedTexts = items
      .filter((i) => i.status === "confirmed")
      .map((i) => i.text);
    const unclearTexts = items
      .filter((i) => i.status === "unclear")
      .map((i) => i.text);
    const missingSlots = items
      .filter((i) => i.status === "missing")
      .map((i) => i.slot);

    expect(confirmedTexts).toEqual([
      "website for our bakery",
      "a menu page",
      "a contact form",
      "We'll send the photos",
    ]);
    expect(unclearTexts).toEqual(["modern", "ASAP"]);
    expect(missingSlots).toEqual(["budget", "definition_of_done"]);

    const brief = generateBriefSections(items);
    const budgetLine = brief
      .find((s) => s.title === "Constraints & budget")
      ?.lines.find((l) => l.label === "Budget");
    expect(budgetLine?.value).toBe("To be confirmed");

    const questions = generateRankedQuestions(items, GOLDEN_EXAMPLE_TEXT);
    expect(questions.length).toBeGreaterThanOrEqual(6);
    const top5Slots = questions.slice(0, 5).map((q) => q.slot);
    expect(top5Slots).toEqual([
      "deadline",
      "budget",
      "pages",
      "responsibilities",
      "definition_of_done",
    ]);
    expect(
      questions[3].question.toLowerCase()
    ).toContain("who writes the text");
    expect(questions[5].slot).toBe("design");
    expect(questions[5].question.toLowerCase()).toContain("modern");
  });
});
