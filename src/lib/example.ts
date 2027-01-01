import { BriefItem } from "./types";
import { buildItemsFromAI } from "./rules";

export const GOLDEN_EXAMPLE_TEXT =
  "Hi, we need a modern website for our bakery with a menu page and a contact form. We'll send the photos. Need it ASAP.";

/**
 * Stored verified result for the "Try the example" button ("Saved example").
 */
export function getSavedExampleItems(): BriefItem[] {
  const items = buildItemsFromAI(GOLDEN_EXAMPLE_TEXT, [
    { slot: "goal", quote: "website for our bakery" },
    { slot: "design", quote: "modern" },
    { slot: "pages", quote: "a menu page" },
    { slot: "features", quote: "a contact form" },
    { slot: "content", quote: "We'll send the photos" },
    { slot: "deadline", quote: "ASAP" },
  ]);

  return items.map((item) =>
    item.status === "missing" ? item : { ...item, source: "example" }
  );
}
