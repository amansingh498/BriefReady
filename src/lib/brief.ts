import { BriefItem, BriefSection, SlotId } from "./types";
import { responsibilityItemCoversContent } from "./rules";

function formatSlotValue(
  items: BriefItem[],
  slot: SlotId
): { value: string; confirmed: boolean } {
  const slotItems = items.filter((item) => item.slot === slot);
  const confirmed = slotItems.filter((item) => item.status === "confirmed");

  if (confirmed.length > 0) {
    return {
      value: confirmed.map((item) => item.text).join("; "),
      confirmed: true,
    };
  }

  if (slot === "content") {
    const sharedContent = items.filter(
      (item) =>
        item.slot === "responsibilities" &&
        item.status === "confirmed" &&
        responsibilityItemCoversContent(item.text)
    );
    if (sharedContent.length > 0) {
      return {
        value: sharedContent.map((item) => item.text).join("; "),
        confirmed: true,
      };
    }
  }

  return {
    value: "To be confirmed",
    confirmed: false,
  };
}

/**
 * Generates a structured client brief from templates plus verified/user-confirmed items only.
 * Unconfirmed items strictly read "To be confirmed".
 */
export function generateBriefSections(items: BriefItem[]): BriefSection[] {
  const goal = formatSlotValue(items, "goal");
  const pages = formatSlotValue(items, "pages");
  const design = formatSlotValue(items, "design");
  const features = formatSlotValue(items, "features");
  const constraintsConfirmed = items.filter(
    (item) => item.slot === "constraints" && item.status === "confirmed"
  );
  const constraintsUnclear = items.filter(
    (item) => item.slot === "constraints" && item.status === "unclear"
  );
  const budget = formatSlotValue(items, "budget");
  const deadline = formatSlotValue(items, "deadline");
  const content = formatSlotValue(items, "content");
  const responsibilities = formatSlotValue(items, "responsibilities");
  const done = formatSlotValue(items, "definition_of_done");

  return [
    {
      title: "Deliverables",
      lines: [
        { label: "Goal", value: goal.value, confirmed: goal.confirmed },
        { label: "Pages & screens", value: pages.value, confirmed: pages.confirmed },
        { label: "Look & style", value: design.value, confirmed: design.confirmed },
      ],
    },
    {
      title: "Features",
      lines: [
        { label: "Confirmed features", value: features.value, confirmed: features.confirmed },
      ],
    },
    {
      title: "Constraints & budget",
      lines: [
        {
          label: "Constraints",
          value:
            constraintsConfirmed.length > 0
              ? constraintsConfirmed.map((c) => c.text).join("; ")
              : constraintsUnclear.length > 0
                ? "To be confirmed"
                : "None stated",
          confirmed: constraintsConfirmed.length > 0,
        },
        { label: "Budget", value: budget.value, confirmed: budget.confirmed },
      ],
    },
    {
      title: "Dates",
      lines: [
        { label: "Target timeline", value: deadline.value, confirmed: deadline.confirmed },
      ],
    },
    {
      title: "Responsibilities",
      lines: [
        { label: "Content & assets", value: content.value, confirmed: content.confirmed },
        {
          label: "Ownership & approvals",
          value: responsibilities.value,
          confirmed: responsibilities.confirmed,
        },
        { label: "Definition of done", value: done.value, confirmed: done.confirmed },
      ],
    },
  ];
}

export function formatBriefAsText(items: BriefItem[]): string {
  const sections = generateBriefSections(items);
  return sections
    .map((section) => {
      const lines = section.lines
        .map((line) => `- ${line.label}: ${line.value}`)
        .join("\n");
      return `${section.title}\n${lines}`;
    })
    .join("\n\n");
}
