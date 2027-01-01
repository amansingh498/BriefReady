import { describe, expect, it } from "vitest";
import { buildItemsFromAI, buildItemsRulesOnly } from "../rules";
import { verifyQuote } from "../verifier";
import { redactPII } from "../redact";
import { generateRankedQuestions } from "../questions";
import { GOLDEN_EXAMPLE_TEXT, getSavedExampleItems } from "../example";

describe("Hinglish request support", () => {
  it("verifies verbatim Hinglish quotes and marks jaldi, accha sa, shayad, and nahi as Unclear", () => {
    const text =
      "Humari bakery ke liye accha sa website chahiye, menu page aur contact form ke saath. Photos hum bhej denge. Jaldi chahiye. Shayad blog bhi add kar sakte hain. User login nahi chahiye.";

    const items = buildItemsFromAI(text, [
      { slot: "goal", quote: "bakery ke liye" },
      { slot: "design", quote: "accha sa" },
      { slot: "pages", quote: "menu page" },
      { slot: "features", quote: "contact form" },
      { slot: "content", quote: "Photos hum bhej denge" },
      { slot: "deadline", quote: "Jaldi" },
      { slot: "pages", quote: "blog" },
      { slot: "features", quote: "User login" },
    ]);

    const confirmed = items
      .filter((i) => i.status === "confirmed")
      .map((i) => i.quote);
    expect(confirmed).toEqual([
      "bakery ke liye",
      "menu page",
      "contact form",
      "Photos hum bhej denge",
    ]);

    // Cross-slot satisfaction from Hinglish "Photos hum bhej denge" -> Responsibilities not Missing
    expect(
      items.some(
        (i) => i.slot === "responsibilities" && i.status === "missing"
      )
    ).toBe(false);

    const designItem = items.find((i) => i.quote === "accha sa");
    expect(designItem?.status).toBe("unclear");

    const deadlineItem = items.find((i) => i.quote === "Jaldi");
    expect(deadlineItem?.status).toBe("unclear");

    const hedgeItem = items.find((i) => i.quote === "blog");
    expect(hedgeItem?.status).toBe("unclear");

    const negItem = items.find((i) => i.quote === "User login");
    expect(negItem?.status).toBe("unclear");
    expect(negItem?.note).toBe("Possible exclusion: confirm");

    // Questions keep "Who writes the text?" when photos are sent without text copy
    const qs = generateRankedQuestions(items, text);
    expect(
      qs.some((q) => q.question.toLowerCase().includes("who writes the text"))
    ).toBe(true);
  });

  it("handles Hinglish uncertainty phrases like confirm nahi without false exclusion note and catches bina", () => {
    const text =
      "Budget abhi confirm nahi hai. Payment gateway ke bina site banani hai.";
    const items = buildItemsFromAI(text, [
      { slot: "budget", quote: "Budget" },
      { slot: "features", quote: "Payment gateway" },
    ]);

    const budget = items.find((i) => i.slot === "budget");
    expect(budget?.status).toBe("unclear");
    expect(budget?.note).toContain("uncertain");

    const gateway = items.find((i) => i.quote === "Payment gateway");
    expect(gateway?.status).toBe("unclear");
    expect(gateway?.note).toBe("Possible exclusion: confirm");
  });

  it("flags Hinglish vague terms in rules-only mode and masks Hinglish PII", () => {
    const raw =
      "Email raju@bakery.in ya +91 98765 43210 pe call karo. Site jaldi se aur badhiya sa chahiye.";
    const redacted = redactPII(raw);
    expect(redacted.emailCount).toBe(1);
    expect(redacted.phoneCount).toBe(1);
    expect(redacted.maskedText.length).toBe(raw.length);

    const rulesItems = buildItemsRulesOnly(redacted.maskedText);
    expect(rulesItems.some((i) => i.status === "confirmed")).toBe(false);
    expect(rulesItems.some((i) => i.quote === "jaldi se")).toBe(true);
    expect(rulesItems.some((i) => i.quote === "badhiya sa")).toBe(true);
  });

  it("handles bad/empty input, repeat calls, and English golden test cleanly without false positives", () => {
    expect(verifyQuote("Yoga mat store website", "yoga mat")).not.toBeNull();
    const yogaItems = buildItemsFromAI("Need a yoga mat store website.", [
      { slot: "goal", quote: "yoga mat store website" },
    ]);
    expect(yogaItems.find((i) => i.slot === "goal")?.status).toBe("confirmed");

    const empty = buildItemsRulesOnly("");
    expect(empty.filter((i) => i.status === "missing")).toHaveLength(9);

    const r1 = buildItemsRulesOnly("Jaldi accha sa site chahiye.");
    const r2 = buildItemsRulesOnly("Jaldi accha sa site chahiye.");
    expect(r1.map((i) => i.quote)).toEqual(r2.map((i) => i.quote));

    // Golden test unchanged
    const golden = getSavedExampleItems();
    expect(golden.filter((i) => i.status === "confirmed")).toHaveLength(4);
    expect(generateRankedQuestions(golden, GOLDEN_EXAMPLE_TEXT).length).toBeGreaterThanOrEqual(6);
  });
});
