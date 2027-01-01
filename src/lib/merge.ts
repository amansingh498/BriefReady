import {
  BriefItem,
  ClientMessage,
  MergeChangeEntry,
  ReplyUndoSnapshot,
} from "./types";
import { ensureCoreSlotsChecklist } from "./rules";
import { applyContradictionChecks } from "./contradictions";

function normalizeCompare(text: string): string {
  return text.trim().replace(/\s+/g, " ").toLowerCase();
}

export function isDuplicateMessageText(
  messages: ClientMessage[],
  candidateText: string
): boolean {
  const normCandidate = normalizeCompare(candidateText);
  if (!normCandidate) return false;
  return messages.some(
    (msg) => normalizeCompare(msg.rawText) === normCandidate
  );
}

export interface MergeReplyInput {
  existingItems: BriefItem[];
  existingMessages: ClientMessage[];
  existingHistory: MergeChangeEntry[];
  replyItems: BriefItem[];
  replyMessage: ClientMessage;
}

export interface MergeReplyResult {
  items: BriefItem[];
  messages: ClientMessage[];
  changeHistory: MergeChangeEntry[];
  newChanges: MergeChangeEntry[];
  undoSnapshot: ReplyUndoSnapshot;
}

/**
 * Merges verified items extracted from a client reply into the current brief items,
 * updating statuses, tagging message provenance, and recording reversible change history.
 */
export function mergeReplyIntoSession(
  input: MergeReplyInput
): MergeReplyResult {
  const {
    existingItems,
    existingMessages,
    existingHistory,
    replyItems,
    replyMessage,
  } = input;

  const undoSnapshot: ReplyUndoSnapshot = {
    messageId: replyMessage.id,
    messageLabel: replyMessage.label,
    previousItems: existingItems,
    previousMessages: existingMessages,
    previousHistory: existingHistory,
  };

  // Normalize existing items to preserve message provenance if omitted
  let workingItems: BriefItem[] = existingItems.map((item) =>
    item.status !== "missing" && !item.messageId
      ? { ...item, messageId: "msg-1", messageLabel: "Original request" }
      : item
  );

  const findings = replyItems
    .filter((item) => item.status !== "missing")
    .map((item) => ({
      ...item,
      id: `${replyMessage.id}-${item.id}`,
      messageId: replyMessage.id,
      messageLabel: replyMessage.label,
    }));

  const newChanges: MergeChangeEntry[] = [];
  const now = new Date().toISOString();

  for (const finding of findings) {
    const slotItems = workingItems.filter((i) => i.slot === finding.slot);
    const nonMissingInSlot = slotItems.filter((i) => i.status !== "missing");

    // Deduplicate identical quote already present in the same slot
    const normFindingText = normalizeCompare(finding.quote ?? finding.text);
    const alreadyExists = nonMissingInSlot.some(
      (i) => normalizeCompare(i.quote ?? i.text) === normFindingText
    );
    if (alreadyExists) {
      continue;
    }

    if (nonMissingInSlot.length === 0) {
      // Slot was empty or Missing -> replace Missing placeholder
      workingItems = [
        ...workingItems.filter(
          (i) => !(i.slot === finding.slot && i.status === "missing")
        ),
        finding,
      ];
      newChanges.push({
        id: `chg-${replyMessage.id}-${newChanges.length + 1}`,
        messageId: replyMessage.id,
        messageLabel: replyMessage.label,
        slot: finding.slot,
        action: finding.status === "confirmed" ? "confirmed" : "flagged_unclear",
        previousStatus: slotItems.some((i) => i.status === "missing")
          ? "missing"
          : null,
        newStatus: finding.status,
        previousText: null,
        newText: finding.text,
        quote: finding.quote,
        timestamp: now,
      });
      continue;
    }

    const firstUnclear = nonMissingInSlot.find((i) => i.status === "unclear");
    if (finding.status === "confirmed" && firstUnclear) {
      // Promote an existing Unclear item in this slot to the confirmed reply quote
      workingItems = workingItems.map((i) =>
        i.id === firstUnclear.id ? finding : i
      );
      newChanges.push({
        id: `chg-${replyMessage.id}-${newChanges.length + 1}`,
        messageId: replyMessage.id,
        messageLabel: replyMessage.label,
        slot: finding.slot,
        action: "confirmed",
        previousStatus: "unclear",
        newStatus: "confirmed",
        previousText: firstUnclear.text,
        newText: finding.text,
        quote: finding.quote,
        timestamp: now,
      });
      continue;
    }

    // Existing Confirmed items stay intact (and any conflicting or extra item appends)
    workingItems = [...workingItems, finding];
    newChanges.push({
      id: `chg-${replyMessage.id}-${newChanges.length + 1}`,
      messageId: replyMessage.id,
      messageLabel: replyMessage.label,
      slot: finding.slot,
      action: finding.status === "confirmed" ? "added" : "flagged_unclear",
      previousStatus: null,
      newStatus: finding.status,
      previousText: null,
      newText: finding.text,
      quote: finding.quote,
      timestamp: now,
    });
  }

  const nextMessages = [...existingMessages, replyMessage];
  const { items: finalItems, contradictions } = applyContradictionChecks(
    ensureCoreSlotsChecklist(workingItems),
    nextMessages
  );

  // Reflect contradiction downgrades in newChanges
  const conflictedIds = new Set(contradictions.flatMap((c) => c.itemIds));
  const finalById = new Map(finalItems.map((i) => [i.id, i]));
  const updatedNewChanges = newChanges.map((chg) => {
    const matchedItem = findings.find(
      (f) => f.slot === chg.slot && f.text === chg.newText
    );
    if (matchedItem && conflictedIds.has(matchedItem.id)) {
      const updated = finalById.get(matchedItem.id);
      if (updated) {
        return {
          ...chg,
          action: "flagged_unclear" as const,
          newStatus: "unclear" as const,
        };
      }
    }
    return chg;
  });

  // If an existing item became Unclear due to conflicting with the reply, log it too
  for (const conflict of contradictions) {
    for (const id of conflict.itemIds) {
      const prev = existingItems.find((i) => i.id === id);
      const curr = finalById.get(id);
      if (prev && prev.status === "confirmed" && curr?.status === "unclear") {
        updatedNewChanges.push({
          id: `chg-${replyMessage.id}-conflict-${id}`,
          messageId: replyMessage.id,
          messageLabel: replyMessage.label,
          slot: curr.slot,
          action: "flagged_unclear",
          previousStatus: "confirmed",
          newStatus: "unclear",
          previousText: prev.text,
          newText: conflict.summary,
          quote: curr.quote,
          timestamp: now,
        });
      }
    }
  }

  return {
    items: finalItems,
    messages: nextMessages,
    changeHistory: [...updatedNewChanges, ...existingHistory],
    newChanges: updatedNewChanges,
    undoSnapshot,
  };
}
