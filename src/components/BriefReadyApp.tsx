"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Edit2,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  ALL_SLOTS,
  AnalysisMode,
  BriefItem,
  ClientMessage,
  ItemStatus,
  MAX_INPUT_CHARS,
  MergeChangeEntry,
  ReplyUndoSnapshot,
  SLOT_META,
  SlotId,
} from "@/lib/types";
import { redactPII } from "@/lib/redact";
import {
  buildItemsRulesOnly,
  ensureCoreSlotsChecklist,
  evaluateQuoteStatus,
} from "@/lib/rules";
import { applyContradictionChecks, detectContradictions } from "@/lib/contradictions";
import { isDuplicateMessageText, mergeReplyIntoSession } from "@/lib/merge";
import { formatBriefAsText, generateBriefSections } from "@/lib/brief";
import {
  formatQuestionsAsText,
  generateRankedQuestions,
} from "@/lib/questions";
import { GOLDEN_EXAMPLE_TEXT, getSavedExampleItems } from "@/lib/example";
import {
  clearSavedSession,
  loadSavedSession,
  saveSession,
} from "@/lib/storage";
import { StatusBadge } from "./StatusBadge";
import { OriginalRequestPanel } from "./OriginalRequestPanel";

type StatusFilter = "all" | ItemStatus;
type OutputTab = "brief" | "questions";

interface ConfirmTarget {
  mode: "existing" | "new";
  itemId?: string;
  slot?: SlotId;
  label: string;
}

export function BriefReadyApp() {
  const [inputText, setInputText] = useState("");
  const [submittedText, setSubmittedText] = useState("");
  const [items, setItems] = useState<BriefItem[] | null>(null);
  const [messages, setMessages] = useState<ClientMessage[]>([]);
  const [changeHistory, setChangeHistory] = useState<MergeChangeEntry[]>([]);
  const [replyUndoStack, setReplyUndoStack] = useState<ReplyUndoSnapshot[]>([]);
  const [mode, setMode] = useState<AnalysisMode>("ai");
  const [modeNotice, setModeNotice] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [inputError, setInputError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);

  const [isMergeOpen, setIsMergeOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState<string | null>(null);
  const [isMergingReply, setIsMergingReply] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [activeTab, setActiveTab] = useState<OutputTab>("brief");
  const [showAllQuestions, setShowAllQuestions] = useState(false);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);

  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editDraftText, setEditDraftText] = useState("");
  const [editDraftSlot, setEditDraftSlot] = useState<SlotId>("goal");

  const [isAddingPoint, setIsAddingPoint] = useState(false);
  const [newPointSlot, setNewPointSlot] = useState<SlotId>("features");
  const [newPointText, setNewPointText] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  const [confirmTarget, setConfirmTarget] = useState<ConfirmTarget | null>(null);
  const [undoBackup, setUndoBackup] = useState<BriefItem[] | null>(null);
  const [showNewConfirm, setShowNewConfirm] = useState(false);
  const [isEditingSource, setIsEditingSource] = useState(false);

  const [copiedType, setCopiedType] = useState<OutputTab | null>(null);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    const saved = loadSavedSession();
    if (saved && saved.items.length > 0) {
      setInputText(saved.rawInput);
      setSubmittedText(saved.rawInput);
      setItems(saved.items);
      setMessages(
        saved.messages && saved.messages.length > 0
          ? saved.messages
          : [
              {
                id: "msg-1",
                label: "Original request",
                rawText: saved.rawInput,
                maskedText: saved.maskedInput,
                createdAt: saved.updatedAt,
              },
            ]
      );
      setChangeHistory(saved.changeHistory ?? []);
      setReplyUndoStack(saved.replyUndoStack ?? []);
      setMode(saved.mode);
      setModeNotice(saved.modeNotice ?? null);
    }
    setHasHydrated(true);
  }, []);

  useEffect(() => {
    if (!hasHydrated) return;
    if (items === null) return;
    saveSession({
      rawInput: submittedText,
      maskedInput: redactPII(submittedText).maskedText,
      mode,
      modeNotice: modeNotice ?? undefined,
      items,
      messages,
      changeHistory,
      replyUndoStack,
      updatedAt: new Date().toISOString(),
    });
  }, [
    hasHydrated,
    items,
    submittedText,
    mode,
    modeNotice,
    messages,
    changeHistory,
    replyUndoStack,
  ]);

  const liveRedaction = useMemo(() => redactPII(inputText), [inputText]);
  const replyRedaction = useMemo(() => redactPII(replyText), [replyText]);

  const counts = useMemo(() => {
    if (!items) return { confirmed: 0, unclear: 0, missing: 0 };
    return {
      confirmed: items.filter((i) => i.status === "confirmed").length,
      unclear: items.filter((i) => i.status === "unclear").length,
      missing: items.filter((i) => i.status === "missing").length,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (!items) return [];
    if (statusFilter === "all") return items;
    return items.filter((item) => item.status === statusFilter);
  }, [items, statusFilter]);

  const briefSections = useMemo(
    () => (items ? generateBriefSections(items) : []),
    [items]
  );

  const combinedSourceText = useMemo(
    () =>
      messages.length > 0
        ? messages.map((m) => m.rawText).join("\n")
        : submittedText,
    [messages, submittedText]
  );

  const contradictions = useMemo(
    () => (items ? detectContradictions(items, messages) : []),
    [items, messages]
  );

  const questions = useMemo(
    () =>
      items
        ? generateRankedQuestions(items, combinedSourceText, contradictions)
        : [],
    [items, combinedSourceText, contradictions]
  );

  const visibleQuestions = showAllQuestions ? questions : questions.slice(0, 5);
  const activeItem =
    items?.find((item) => item.id === activeItemId) ?? null;

  const hasResults = items !== null && !isEditingSource;
  const currentStep = !hasResults
    ? 1
    : copiedType !== null
      ? 3
      : 2;

  function announce(msg: string) {
    setLiveAnnouncement(msg);
  }

  async function runAnalysis(rawText: string) {
    if (isLoading) return;

    const trimmed = rawText.trim();
    if (!trimmed) {
      setInputError("Paste a client message first so there is text to check.");
      return;
    }

    if (rawText.length > MAX_INPUT_CHARS) {
      setInputError(
        `Please shorten the message to ${MAX_INPUT_CHARS.toLocaleString()} characters or less.`
      );
      return;
    }

    setInputError(null);
    setApiError(null);
    setIsLoading(true);
    setIsEditingSource(false);
    setUndoBackup(null);
    setConfirmTarget(null);
    setEditingItemId(null);
    setIsAddingPoint(false);
    setStatusFilter("all");
    setActiveItemId(null);
    setShowAllQuestions(false);
    announce("Checking the client request.");

    const { maskedText } = redactPII(rawText);
    const originalMsg: ClientMessage = {
      id: "msg-1",
      label: "Original request",
      rawText,
      maskedText,
      createdAt: new Date().toISOString(),
    };

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: maskedText }),
      });

      const data = (await response.json().catch(() => null)) as
        | { items?: BriefItem[]; error?: string }
        | null;

      if (!response.ok || !data?.items) {
        const fallbackItems = buildItemsRulesOnly(rawText).map((item) =>
          item.status === "missing"
            ? item
            : { ...item, messageId: "msg-1", messageLabel: "Original request" }
        );
        const reason =
          data?.error ??
          "Could not reach the AI service. Switched to rules-only mode.";
        setSubmittedText(rawText);
        setMessages([originalMsg]);
        setChangeHistory([]);
        setReplyUndoStack([]);
        setIsMergeOpen(false);
        setReplyText("");
        setReplyError(null);
        setItems(fallbackItems);
        setMode("rules-only");
        setModeNotice(reason);
        setApiError(reason);
        announce("Switched to rules-only mode. Select words in the request to confirm items.");
        return;
      }

      const taggedItems = data.items.map((item) =>
        item.status === "missing"
          ? item
          : { ...item, messageId: "msg-1", messageLabel: "Original request" }
      );
      setSubmittedText(rawText);
      setMessages([originalMsg]);
      setChangeHistory([]);
      setReplyUndoStack([]);
      setIsMergeOpen(false);
      setReplyText("");
      setReplyError(null);
      setItems(taggedItems);
      setMode("ai");
      setModeNotice(null);
      setApiError(null);
      announce(
        `Check complete: ${taggedItems.filter((i) => i.status === "confirmed").length} confirmed, ${taggedItems.filter((i) => i.status === "unclear").length} unclear.`
      );
    } catch {
      const fallbackItems = buildItemsRulesOnly(rawText).map((item) =>
        item.status === "missing"
          ? item
          : { ...item, messageId: "msg-1", messageLabel: "Original request" }
      );
      const reason =
        "Network or server connection failed. Switched to rules-only mode — vague words are flagged and nothing is auto-confirmed.";
      setSubmittedText(rawText);
      setMessages([originalMsg]);
      setChangeHistory([]);
      setReplyUndoStack([]);
      setIsMergeOpen(false);
      setReplyText("");
      setReplyError(null);
      setItems(fallbackItems);
      setMode("rules-only");
      setModeNotice(reason);
      setApiError(reason);
      announce("Connection failed. Switched to rules-only mode.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleMergeReply() {
    if (!items || isMergingReply) return;
    const trimmed = replyText.trim();
    if (!trimmed) {
      setReplyError("Paste the client's reply first before merging.");
      return;
    }
    if (replyText.length > MAX_INPUT_CHARS) {
      setReplyError(
        `Reply must be ${MAX_INPUT_CHARS.toLocaleString()} characters or less.`
      );
      return;
    }
    if (isDuplicateMessageText(messages, replyText)) {
      setReplyError(
        "This reply matches a message already added. Paste a new reply instead."
      );
      return;
    }

    setReplyError(null);
    setIsMergingReply(true);
    announce("Checking client reply and merging updates.");

    const { maskedText } = redactPII(replyText);
    const replyNumber = messages.length;
    const replyMessage: ClientMessage = {
      id: `msg-${replyNumber + 1}-${Date.now().toString(36)}`,
      label: `Reply ${replyNumber}`,
      rawText: replyText,
      maskedText,
      createdAt: new Date().toISOString(),
    };

    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: maskedText }),
      });

      const data = (await response.json().catch(() => null)) as
        | { items?: BriefItem[]; error?: string }
        | null;

      let replyExtracted: BriefItem[];
      if (!response.ok || !data?.items) {
        replyExtracted = buildItemsRulesOnly(replyText);
        setMode("rules-only");
        setApiError(
          data?.error ??
            "Could not reach AI for the reply. Merged using rules-only mode — select words in the reply to confirm manually."
        );
      } else {
        replyExtracted = data.items;
      }

      const merged = mergeReplyIntoSession({
        existingItems: items,
        existingMessages: messages,
        existingHistory: changeHistory,
        replyItems: replyExtracted,
        replyMessage,
      });

      setItems(merged.items);
      setMessages(merged.messages);
      setChangeHistory(merged.changeHistory);
      setReplyUndoStack((prev) => [merged.undoSnapshot, ...prev]);
      setReplyText("");
      setIsMergeOpen(false);
      setStatusFilter("all");
      announce(
        merged.newChanges.length > 0
          ? `Merged ${replyMessage.label} with ${merged.newChanges.length} update${merged.newChanges.length > 1 ? "s" : ""}.`
          : `Added ${replyMessage.label}. No new items were automatically matched; select words to confirm by hand.`
      );
    } catch {
      const fallbackReplyItems = buildItemsRulesOnly(replyText);
      const merged = mergeReplyIntoSession({
        existingItems: items,
        existingMessages: messages,
        existingHistory: changeHistory,
        replyItems: fallbackReplyItems,
        replyMessage,
      });
      setItems(merged.items);
      setMessages(merged.messages);
      setChangeHistory(merged.changeHistory);
      setReplyUndoStack((prev) => [merged.undoSnapshot, ...prev]);
      setMode("rules-only");
      setApiError(
        "Network failed while checking the reply. Added reply in rules-only mode — select words to confirm by hand."
      );
      setReplyText("");
      setIsMergeOpen(false);
      announce("Added reply in rules-only mode.");
    } finally {
      setIsMergingReply(false);
    }
  }

  function handleUndoLastReply() {
    if (replyUndoStack.length === 0) return;
    const [latest, ...rest] = replyUndoStack;
    setItems(latest.previousItems);
    setMessages(latest.previousMessages);
    setChangeHistory(latest.previousHistory);
    setReplyUndoStack(rest);
    setActiveItemId(null);
    announce(`Undid ${latest.messageLabel} merge.`);
  }

  function handleTryExample() {
    if (isLoading) return;
    setInputError(null);
    setApiError(null);
    setIsEditingSource(false);
    setInputText(GOLDEN_EXAMPLE_TEXT);
    setSubmittedText(GOLDEN_EXAMPLE_TEXT);
    const exampleItems = getSavedExampleItems().map((item) =>
      item.status === "missing"
        ? item
        : { ...item, messageId: "msg-1", messageLabel: "Original request" }
    );
    setMessages([
      {
        id: "msg-1",
        label: "Original request",
        rawText: GOLDEN_EXAMPLE_TEXT,
        maskedText: GOLDEN_EXAMPLE_TEXT,
        createdAt: new Date().toISOString(),
      },
    ]);
    setChangeHistory([]);
    setReplyUndoStack([]);
    setIsMergeOpen(false);
    setReplyText("");
    setReplyError(null);
    setItems(exampleItems);
    setMode("saved-example");
    setModeNotice("Saved example — edit items below or paste your own request.");
    setStatusFilter("all");
    setUndoBackup(null);
    setConfirmTarget(null);
    setEditingItemId(null);
    setIsAddingPoint(false);
    setActiveItemId(exampleItems[0]?.id ?? null);
    setShowAllQuestions(false);
    announce("Loaded saved example brief.");
  }

  function handleConfirmDiscardNew() {
    clearSavedSession();
    setInputText("");
    setSubmittedText("");
    setItems(null);
    setMessages([]);
    setChangeHistory([]);
    setReplyUndoStack([]);
    setIsMergeOpen(false);
    setReplyText("");
    setReplyError(null);
    setMode("ai");
    setModeNotice(null);
    setApiError(null);
    setInputError(null);
    setShowNewConfirm(false);
    setIsEditingSource(false);
    setConfirmTarget(null);
    setUndoBackup(null);
    setActiveItemId(null);
    announce("Cleared brief. Ready for a new request.");
  }

  function startEditItem(item: BriefItem) {
    setEditingItemId(item.id);
    setEditDraftText(item.status === "missing" ? "" : item.text);
    setEditDraftSlot(item.slot);
    setConfirmTarget(null);
  }

  function reconcileAfterItemChange(
    candidateItems: BriefItem[],
    currentMessages: ClientMessage[]
  ): BriefItem[] {
    // Clear stale contradiction notes before recomputing active conflicts
    const cleared = candidateItems.map((item) => {
      if (!item.note?.startsWith("Conflicting ")) return item;
      const msgText =
        currentMessages.find((m) => m.id === item.messageId)?.rawText ??
        submittedText;
      if (
        item.quote &&
        item.start !== null &&
        item.end !== null &&
        item.source !== "manual_typed"
      ) {
        if (item.source === "manual_quote") {
          return { ...item, status: "confirmed" as const, note: undefined };
        }
        const evaluated = evaluateQuoteStatus(
          msgText,
          item.quote,
          item.start,
          item.end
        );
        return { ...item, status: evaluated.status, note: evaluated.note };
      }
      return { ...item, note: undefined };
    });

    return applyContradictionChecks(cleared, currentMessages).items;
  }

  function saveEditItem(item: BriefItem) {
    if (!items) return;
    const cleaned = editDraftText.trim();
    if (!cleaned) return;

    const matchesExistingQuote =
      item.quote !== null && cleaned === item.quote && item.start !== null;

    const updated = items.map((current) => {
      if (current.id !== item.id) return current;
      if (matchesExistingQuote) {
        return {
          ...current,
          slot: editDraftSlot,
          text: cleaned,
        };
      }
      return {
        ...current,
        slot: editDraftSlot,
        status: "unclear" as const,
        text: cleaned,
        quote: null,
        start: null,
        end: null,
        source: "manual_typed" as const,
        note: "Added by you, not from client",
      };
    });

    setItems(reconcileAfterItemChange(ensureCoreSlotsChecklist(updated), messages));
    setEditingItemId(null);
    announce(
      matchesExistingQuote
        ? "Item updated."
        : "Updated as added by you, not from client. Select words in request to mark Confirmed."
    );
  }

  function handleDeleteItem(itemId: string) {
    if (!items) return;
    setUndoBackup(items);
    const remaining = items.filter((item) => item.id !== itemId);
    // Keep deleted Missing rows hidden, while clearing any resolved contradiction on survivors
    setItems(reconcileAfterItemChange(remaining, messages));
    if (activeItemId === itemId) setActiveItemId(null);
    if (editingItemId === itemId) setEditingItemId(null);
    announce("Item deleted. Undo available.");
  }

  function handleUndoDelete() {
    if (!undoBackup) return;
    setItems(undoBackup);
    setUndoBackup(null);
    announce("Deleted item restored.");
  }

  function handleConfirmSelection(selection: {
    quote: string;
    start: number;
    end: number;
    messageId: string;
    messageLabel: string;
  }) {
    if (!items || !confirmTarget) return;

    let updated: BriefItem[];
    if (confirmTarget.mode === "existing" && confirmTarget.itemId) {
      updated = items.map((item) =>
        item.id === confirmTarget.itemId
          ? {
              ...item,
              status: "confirmed" as const,
              text: selection.quote,
              quote: selection.quote,
              start: selection.start,
              end: selection.end,
              source: "manual_quote" as const,
              messageId: selection.messageId,
              messageLabel: selection.messageLabel,
              note: undefined,
            }
          : item
      );
    } else {
      const targetSlot = confirmTarget.slot ?? newPointSlot;
      const newItem: BriefItem = {
        id: `manual-${Date.now().toString(36)}`,
        slot: targetSlot,
        status: "confirmed",
        text: selection.quote,
        quote: selection.quote,
        start: selection.start,
        end: selection.end,
        source: "manual_quote",
        messageId: selection.messageId,
        messageLabel: selection.messageLabel,
      };
      // Remove empty Missing placeholder for that slot once confirmed
      updated = [
        ...items.filter(
          (i) => !(i.slot === targetSlot && i.status === "missing")
        ),
        newItem,
      ];
      setIsAddingPoint(false);
      setNewPointText("");
    }

    const normalized = reconcileAfterItemChange(
      ensureCoreSlotsChecklist(updated),
      messages
    );
    setItems(normalized);
    setConfirmTarget(null);
    announce(`Confirmed "${selection.quote}" from request.`);
  }

  function handleAddTypedPoint() {
    if (!items) return;
    const cleaned = newPointText.trim();
    if (!cleaned) {
      setAddError("Type a note or select words from the client request.");
      return;
    }

    const added: BriefItem = {
      id: `typed-${Date.now().toString(36)}`,
      slot: newPointSlot,
      status: "unclear",
      text: cleaned,
      quote: null,
      start: null,
      end: null,
      source: "manual_typed",
      note: "Added by you, not from client",
    };

    const next = ensureCoreSlotsChecklist([
      ...items.filter(
        (i) => !(i.slot === newPointSlot && i.status === "missing")
      ),
      added,
    ]);

    setItems(next);
    setNewPointText("");
    setAddError(null);
    setIsAddingPoint(false);
    setActiveItemId(added.id);
    announce("Added note labelled as added by you, not from client.");
  }

  async function handleCopy(kind: OutputTab) {
    if (!items) return;
    setCopyError(null);
    const content =
      kind === "brief"
        ? formatBriefAsText(items)
        : formatQuestionsAsText(questions);

    try {
      await navigator.clipboard.writeText(content);
      setCopiedType(kind);
      announce(kind === "brief" ? "Brief copied." : "Questions copied.");
      setTimeout(() => {
        setCopiedType((current) => (current === kind ? null : current));
      }, 2000);
    } catch {
      setCopyError(
        `Could not access your clipboard to copy ${kind}. Select the text below and press Ctrl+C / Cmd+C.`
      );
    }
  }

  const steps = [
    { num: 1, label: "Paste" },
    { num: 2, label: "Check" },
    { num: 3, label: "Send" },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      {/* Header + 3-step bar */}
      <header className="mb-6 flex flex-col gap-4 border-b border-[#e4e4e0] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="text-xl font-bold tracking-tight text-zinc-950">
              BriefReady
            </span>
            <span className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-xs font-medium text-zinc-700">
              No quote, no Confirmed
            </span>
          </div>
          <p className="mt-1 text-sm text-zinc-600">
            Turn messy client messages into verified briefs before you quote.
          </p>
        </div>

        <nav aria-label="Workflow steps" className="flex items-center gap-2">
          {steps.map((step) => {
            const isActive = currentStep === step.num;
            const isDone = currentStep > step.num;
            return (
              <div
                key={step.num}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium ${
                  isActive
                    ? "border-blue-700 bg-blue-50 text-blue-800"
                    : isDone
                      ? "border-zinc-300 bg-white text-zinc-800"
                      : "border-zinc-200 bg-transparent text-zinc-500"
                }`}
              >
                <span
                  className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-xs font-semibold ${
                    isActive
                      ? "bg-blue-700 text-white"
                      : "bg-zinc-200 text-zinc-700"
                  }`}
                >
                  {step.num}
                </span>
                <span>{step.label}</span>
              </div>
            );
          })}
        </nav>
      </header>

      {/* Start / Edit Input Screen */}
      {items === null || isEditingSource ? (
        <main className="mx-auto max-w-3xl">
          <div className="rounded-xl border border-[#e4e4e0] bg-white p-5 sm:p-8">
            <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
              Check what a client actually confirmed before you quote.
            </h1>

            <div className="mt-6">
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="client-request-input"
                  className="text-base font-semibold text-zinc-900"
                >
                  Client message
                </label>
                <span
                  className={`text-sm ${
                    inputText.length >= MAX_INPUT_CHARS
                      ? "font-medium text-amber-800"
                      : "text-zinc-600"
                  }`}
                >
                  {inputText.length.toLocaleString()} /{" "}
                  {MAX_INPUT_CHARS.toLocaleString()}
                </span>
              </div>
              <p id="client-request-helper" className="mt-1 text-sm text-zinc-600">
                Paste one message from your client
              </p>

              <textarea
                id="client-request-input"
                aria-describedby="client-request-helper ai-privacy-notice"
                value={inputText}
                maxLength={MAX_INPUT_CHARS}
                rows={7}
                disabled={isLoading}
                onChange={(e) => {
                  setInputText(e.target.value.slice(0, MAX_INPUT_CHARS));
                  if (inputError) setInputError(null);
                }}
                placeholder="Paste a client email, Slack message, or WhatsApp note here..."
                className="mt-3 w-full rounded-lg border border-zinc-300 bg-white p-4 text-base leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600 disabled:bg-zinc-50"
              />

              {liveRedaction.emailCount > 0 || liveRedaction.phoneCount > 0 ? (
                <p className="mt-2 text-sm text-zinc-700">
                  Browser privacy check:{" "}
                  {[
                    liveRedaction.emailCount > 0
                      ? `${liveRedaction.emailCount} email${liveRedaction.emailCount > 1 ? "s" : ""}`
                      : null,
                    liveRedaction.phoneCount > 0
                      ? `${liveRedaction.phoneCount} phone number${liveRedaction.phoneCount > 1 ? "s" : ""}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" and ")}{" "}
                  will be masked before sending to AI.
                </p>
              ) : null}

              {inputError ? (
                <p
                  role="alert"
                  className="mt-2 flex items-center gap-1.5 text-sm font-medium text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{inputError}</span>
                </p>
              ) : null}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isLoading || inputText.trim().length === 0}
                  onClick={() => runAnalysis(inputText)}
                  className="min-h-[44px] rounded-lg bg-blue-700 px-5 py-2.5 text-base font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600"
                >
                  {isLoading ? "Checking request..." : "Create brief"}
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={handleTryExample}
                  className="min-h-[44px] rounded-lg border border-zinc-300 bg-white px-4 py-2.5 text-base font-medium text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Try the example
                </button>

                {items !== null && isEditingSource ? (
                  <button
                    type="button"
                    onClick={() => setIsEditingSource(false)}
                    className="min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900"
                  >
                    Back to current brief
                  </button>
                ) : null}
              </div>

              <div
                id="ai-privacy-notice"
                className="mt-6 rounded-lg border border-zinc-200 bg-[#fafaf9] p-4 text-sm text-zinc-700"
              >
                <p className="font-medium text-zinc-900">
                  AI &amp; privacy notice
                </p>
                <p className="mt-1">
                  AI is used to suggest quotes from your text. On Gemini&apos;s
                  unpaid tier, Google may use submitted content to improve its
                  products and human reviewers may read it. Do not paste
                  sensitive data; browser redaction of emails and phone numbers
                  is imperfect.
                </p>
              </div>
            </div>
          </div>

          {isLoading ? (
            <div
              aria-busy="true"
              className="mt-6 rounded-xl border border-[#e4e4e0] bg-white p-6"
            >
              <p className="text-base font-medium text-zinc-800">
                Checking the request and verifying every quote...
              </p>
              <div className="mt-4 space-y-3">
                <div className="h-5 w-2/3 rounded bg-zinc-200" />
                <div className="h-16 w-full rounded bg-zinc-100" />
                <div className="h-16 w-full rounded bg-zinc-100" />
              </div>
            </div>
          ) : null}
        </main>
      ) : (
        /* Results Screen */
        <main className="space-y-5">
          {/* Top bar: mode badge + New request */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {mode === "saved-example" ? (
                <span className="rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-sm font-medium text-blue-900">
                  Saved example
                </span>
              ) : mode === "rules-only" ? (
                <span className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-sm font-medium text-amber-800">
                  Rules-only mode
                </span>
              ) : (
                <span className="rounded-full border border-zinc-300 bg-white px-3 py-1 text-sm font-medium text-zinc-700">
                  Verified from client text
                </span>
              )}
              {modeNotice && mode === "saved-example" ? (
                <span className="text-sm text-zinc-600">{modeNotice}</span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsMergeOpen((prev) => !prev);
                  setReplyError(null);
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-blue-700 bg-blue-50 px-3.5 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-100"
              >
                <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
                <span>Merge reply</span>
              </button>
              <button
                type="button"
                onClick={() => setShowNewConfirm(true)}
                className="min-h-[40px] rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
              >
                New request
              </button>
            </div>
          </div>

          {isMergeOpen ? (
            <section
              aria-label="Merge client reply"
              className="rounded-xl border border-blue-200 bg-white p-4 sm:p-5"
            >
              <div className="flex items-baseline justify-between gap-2">
                <label
                  htmlFor="client-reply-input"
                  className="text-base font-semibold text-zinc-900"
                >
                  Paste client reply
                </label>
                <span className="text-sm text-zinc-600">
                  {replyText.length.toLocaleString()} /{" "}
                  {MAX_INPUT_CHARS.toLocaleString()}
                </span>
              </div>
              <p className="mt-0.5 text-sm text-zinc-600">
                Verified quotes from the reply update Missing or Unclear items
                and keep a reversible history.
              </p>

              <textarea
                id="client-reply-input"
                value={replyText}
                maxLength={MAX_INPUT_CHARS}
                rows={4}
                disabled={isMergingReply}
                onChange={(e) => {
                  setReplyText(e.target.value.slice(0, MAX_INPUT_CHARS));
                  if (replyError) setReplyError(null);
                }}
                placeholder="Paste the client's follow-up message here..."
                className="mt-3 w-full rounded-lg border border-zinc-300 bg-white p-3.5 text-base leading-relaxed text-zinc-900 placeholder:text-zinc-400 focus:border-blue-600"
              />

              {replyRedaction.emailCount > 0 ||
              replyRedaction.phoneCount > 0 ? (
                <p className="mt-2 text-sm text-zinc-700">
                  Browser privacy check:{" "}
                  {[
                    replyRedaction.emailCount > 0
                      ? `${replyRedaction.emailCount} email${replyRedaction.emailCount > 1 ? "s" : ""}`
                      : null,
                    replyRedaction.phoneCount > 0
                      ? `${replyRedaction.phoneCount} phone number${replyRedaction.phoneCount > 1 ? "s" : ""}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" and ")}{" "}
                  will be masked before sending.
                </p>
              ) : null}

              {replyError ? (
                <p
                  role="alert"
                  className="mt-2 flex items-center gap-1.5 text-sm font-medium text-red-700"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{replyError}</span>
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isMergingReply || replyText.trim().length === 0}
                  onClick={handleMergeReply}
                  className="min-h-[40px] rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-zinc-300 disabled:text-zinc-600"
                >
                  {isMergingReply ? "Merging reply..." : "Apply reply"}
                </button>
                <button
                  type="button"
                  disabled={isMergingReply}
                  onClick={() => {
                    setIsMergeOpen(false);
                    setReplyError(null);
                  }}
                  className="min-h-[40px] rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Cancel
                </button>
              </div>
            </section>
          ) : null}

          {messages.length > 1 || replyUndoStack.length > 0 ? (
            <section
              aria-label="Reply merge change history"
              className="rounded-xl border border-[#e4e4e0] bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-zinc-900">
                    Reply change history
                  </h2>
                  <p className="text-sm text-zinc-600">
                    {changeHistory.length > 0
                      ? `${changeHistory.length} change${changeHistory.length > 1 ? "s" : ""} merged from client replies`
                      : "Reply added; no automatic status changes yet."}
                  </p>
                </div>
                {replyUndoStack.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleUndoLastReply}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-blue-700 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Undo {replyUndoStack[0].messageLabel}</span>
                  </button>
                ) : null}
              </div>

              {changeHistory.length > 0 ? (
                <div className="mt-3 space-y-2">
                  <ul className="space-y-1.5 text-sm text-zinc-800">
                    {(showAllHistory
                      ? changeHistory
                      : changeHistory.slice(0, 4)
                    ).map((chg) => (
                      <li
                        key={chg.id}
                        className="rounded-lg border border-zinc-200 bg-[#fafaf9] px-3 py-2"
                      >
                        <span className="font-semibold text-zinc-900">
                          {SLOT_META[chg.slot].label}
                        </span>{" "}
                        ({chg.messageLabel}):{" "}
                        <span>
                          {chg.previousStatus ?? "new"} &rarr; {chg.newStatus}
                        </span>{" "}
                        &mdash; &ldquo;{chg.newText}&rdquo;
                      </li>
                    ))}
                  </ul>
                  {changeHistory.length > 4 ? (
                    <button
                      type="button"
                      onClick={() => setShowAllHistory((prev) => !prev)}
                      className="text-sm font-medium text-blue-800 hover:underline"
                    >
                      {showAllHistory
                        ? "Show fewer changes"
                        : `Show all ${changeHistory.length} changes`}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </section>
          ) : null}

          {showNewConfirm ? (
            <div
              role="region"
              aria-label="Confirm clearing current brief"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-300 bg-white p-4"
            >
              <p className="text-base font-medium text-zinc-900">
                Start a new request? This will discard your current brief and
                edits.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleConfirmDiscardNew}
                  className="min-h-[40px] rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                >
                  Discard &amp; start new
                </button>
                <button
                  type="button"
                  onClick={() => setShowNewConfirm(false)}
                  className="min-h-[40px] rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Keep working
                </button>
              </div>
            </div>
          ) : null}

          {apiError || mode === "rules-only" ? (
            <div
              role="status"
              className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
            >
              <div className="space-y-1">
                <p className="text-base font-semibold">
                  Rules-only mode active
                </p>
                <p className="text-sm">
                  {apiError ??
                    modeNotice ??
                    "AI extraction is unavailable. Vague words are flagged and nothing is auto-Confirmed — select words in the request to confirm items by hand."}
                </p>
              </div>
              <button
                type="button"
                disabled={isLoading}
                onClick={() => runAnalysis(submittedText)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-400 bg-white px-3.5 py-2 text-sm font-medium text-amber-900 hover:bg-amber-100"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Retry AI</span>
              </button>
            </div>
          ) : null}

          {isLoading ? (
            <div
              aria-busy="true"
              className="rounded-xl border border-[#e4e4e0] bg-white p-6"
            >
              <p className="text-base font-medium text-zinc-800">
                Checking the request and verifying every quote...
              </p>
              <div className="mt-4 space-y-3">
                <div className="h-5 w-2/3 rounded bg-zinc-200" />
                <div className="h-16 w-full rounded bg-zinc-100" />
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Left sticky original request */}
              <div className="lg:col-span-5 lg:sticky lg:top-6 lg:self-start">
                <OriginalRequestPanel
                  messages={
                    messages.length > 0
                      ? messages
                      : [
                          {
                            id: "msg-1",
                            label: "Original request",
                            rawText: submittedText,
                            maskedText: submittedText,
                            createdAt: "",
                          },
                        ]
                  }
                  activeItem={activeItem}
                  isConfirmMode={confirmTarget !== null}
                  confirmLabel={confirmTarget?.label}
                  onConfirmSelection={handleConfirmSelection}
                  onCancelConfirm={() => setConfirmTarget(null)}
                  onEditSourceInput={() => {
                    setInputText(submittedText);
                    setIsEditingSource(true);
                  }}
                />
              </div>

              {/* Right: Count summary + Checklist + Brief/Questions tabs */}
              <div className="space-y-6 lg:col-span-7">
                {/* Count summary filters */}
                <section
                  aria-label="Filter requirements by status"
                  className="flex flex-wrap items-center gap-2 rounded-xl border border-[#e4e4e0] bg-white p-4"
                >
                  <button
                    type="button"
                    onClick={() => setStatusFilter("all")}
                    aria-pressed={statusFilter === "all"}
                    className={`min-h-[40px] rounded-lg border px-3.5 py-1.5 text-sm font-semibold ${
                      statusFilter === "all"
                        ? "border-blue-700 bg-blue-50 text-blue-800"
                        : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                    }`}
                  >
                    All ({items.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("confirmed")}
                    aria-pressed={statusFilter === "confirmed"}
                    className={`min-h-[40px] rounded-lg border px-3.5 py-1.5 text-sm font-semibold ${
                      statusFilter === "confirmed"
                        ? "border-green-600 bg-green-100 text-green-900"
                        : "border-green-200 bg-green-50 text-green-800 hover:bg-green-100"
                    }`}
                  >
                    {counts.confirmed} Confirmed
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("unclear")}
                    aria-pressed={statusFilter === "unclear"}
                    className={`min-h-[40px] rounded-lg border px-3.5 py-1.5 text-sm font-semibold ${
                      statusFilter === "unclear"
                        ? "border-amber-600 bg-amber-100 text-amber-950"
                        : "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    }`}
                  >
                    {counts.unclear} Unclear
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter("missing")}
                    aria-pressed={statusFilter === "missing"}
                    className={`min-h-[40px] rounded-lg border px-3.5 py-1.5 text-sm font-semibold ${
                      statusFilter === "missing"
                        ? "border-red-600 bg-red-100 text-red-900"
                        : "border-red-200 bg-red-50 text-red-800 hover:bg-red-100"
                    }`}
                  >
                    {counts.missing} Missing
                  </button>
                </section>

                {contradictions.length > 0 ? (
                  <section
                    role="status"
                    aria-label="Detected contradictions"
                    className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-950"
                  >
                    <h2 className="text-base font-semibold">
                      Possible contradiction{contradictions.length > 1 ? "s" : ""} found
                    </h2>
                    <p className="mt-0.5 text-sm">
                      Conflicting statements are marked Unclear until you delete
                      one side or confirm with the client.
                    </p>
                    <ul className="mt-3 space-y-2">
                      {contradictions.map((c) => (
                        <li
                          key={c.id}
                          className="rounded-lg border border-amber-200 bg-white p-3 text-sm text-zinc-900"
                        >
                          <p className="font-semibold text-amber-900">
                            {SLOT_META[c.slot].label}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setStatusFilter("all");
                                setActiveItemId(c.itemIds[0]);
                              }}
                              className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-left text-sm font-medium text-amber-950 hover:bg-amber-100"
                            >
                              {c.messageLabels[0]}: &ldquo;{c.quotes[0]}&rdquo;
                            </button>
                            <span className="text-xs font-semibold text-zinc-500">
                              vs
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setStatusFilter("all");
                                setActiveItemId(c.itemIds[1]);
                              }}
                              className="rounded border border-amber-300 bg-amber-50 px-2.5 py-1 text-left text-sm font-medium text-amber-950 hover:bg-amber-100"
                            >
                              {c.messageLabels[1]}: &ldquo;{c.quotes[1]}&rdquo;
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {undoBackup ? (
                  <div
                    role="status"
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-300 bg-white px-4 py-3"
                  >
                    <span className="text-sm font-medium text-zinc-800">
                      Item removed.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleUndoDelete}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-blue-700 bg-blue-50 px-3 py-1 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        <span>Undo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setUndoBackup(null)}
                        className="min-h-[36px] rounded-lg px-2 py-1 text-sm text-zinc-600 hover:text-zinc-900"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ) : null}

                {/* Step 2: Check requirements */}
                <section
                  aria-label="Scope check points"
                  className="rounded-xl border border-[#e4e4e0] bg-white p-4 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-zinc-900">
                        2. Scope check
                      </h2>
                      <p className="text-sm text-zinc-600">
                        Every Confirmed point is backed by an exact client quote.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setIsAddingPoint((prev) => !prev);
                        setAddError(null);
                      }}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      <span>Add point</span>
                    </button>
                  </div>

                  {isAddingPoint ? (
                    <div className="mt-4 space-y-3 rounded-lg border border-zinc-200 bg-[#fafaf9] p-4">
                      <div>
                        <label
                          htmlFor="new-point-category"
                          className="block text-sm font-medium text-zinc-900"
                        >
                          Category
                        </label>
                        <select
                          id="new-point-category"
                          value={newPointSlot}
                          onChange={(e) =>
                            setNewPointSlot(e.target.value as SlotId)
                          }
                          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900"
                        >
                          {ALL_SLOTS.map((slotId) => (
                            <option key={slotId} value={slotId}>
                              {SLOT_META[slotId].label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="new-point-note"
                          className="block text-sm font-medium text-zinc-900"
                        >
                          Your note (marked &ldquo;Added by you, not from
                          client&rdquo;)
                        </label>
                        <input
                          id="new-point-note"
                          type="text"
                          value={newPointText}
                          onChange={(e) => {
                            setNewPointText(e.target.value);
                            if (addError) setAddError(null);
                          }}
                          placeholder="e.g. Client asked on call for Stripe checkout"
                          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900"
                        />
                      </div>

                      {addError ? (
                        <p role="alert" className="text-sm font-medium text-red-700">
                          {addError}
                        </p>
                      ) : null}

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={handleAddTypedPoint}
                          className="min-h-[40px] rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                        >
                          Save typed note
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmTarget({
                              mode: "new",
                              slot: newPointSlot,
                              label: SLOT_META[newPointSlot].label,
                            })
                          }
                          className="min-h-[40px] rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-blue-800"
                        >
                          Confirm from request words
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsAddingPoint(false);
                            setAddError(null);
                          }}
                          className="min-h-[40px] rounded-lg px-3 py-2 text-sm font-medium text-zinc-600 hover:text-zinc-900"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : null}

                  <ul className="mt-4 space-y-3">
                    {filteredItems.length === 0 ? (
                      <li className="rounded-lg border border-zinc-200 bg-[#fafaf9] p-4 text-sm text-zinc-600">
                        No items match this filter.
                      </li>
                    ) : (
                      filteredItems.map((item) => {
                        const meta = SLOT_META[item.slot];
                        const isActive = activeItemId === item.id;
                        const isEditing = editingItemId === item.id;

                        return (
                          <li
                            key={item.id}
                            onMouseEnter={() => setActiveItemId(item.id)}
                            className={`rounded-lg border p-4 transition-colors ${
                              isActive
                                ? "border-blue-600 bg-blue-50/30"
                                : "border-zinc-200 bg-white"
                            }`}
                          >
                            {isEditing ? (
                              <div className="space-y-3">
                                <div>
                                  <label
                                    htmlFor={`edit-cat-${item.id}`}
                                    className="block text-sm font-medium text-zinc-900"
                                  >
                                    Category
                                  </label>
                                  <select
                                    id={`edit-cat-${item.id}`}
                                    value={editDraftSlot}
                                    onChange={(e) =>
                                      setEditDraftSlot(e.target.value as SlotId)
                                    }
                                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900"
                                  >
                                    {ALL_SLOTS.map((slotId) => (
                                      <option key={slotId} value={slotId}>
                                        {SLOT_META[slotId].label}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                                <div>
                                  <label
                                    htmlFor={`edit-text-${item.id}`}
                                    className="block text-sm font-medium text-zinc-900"
                                  >
                                    Wording (typed edits are labelled &ldquo;Added
                                    by you, not from client&rdquo;)
                                  </label>
                                  <input
                                    id={`edit-text-${item.id}`}
                                    type="text"
                                    value={editDraftText}
                                    onChange={(e) =>
                                      setEditDraftText(e.target.value)
                                    }
                                    className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900"
                                  />
                                </div>
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    onClick={() => saveEditItem(item)}
                                    className="min-h-[40px] rounded-lg bg-blue-700 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-blue-800"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingItemId(null)}
                                    className="min-h-[40px] rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-2.5">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <StatusBadge status={item.status} />
                                    <span className="text-sm font-semibold text-zinc-900">
                                      {meta.label}
                                    </span>
                                  </div>
                                  <span className="text-xs text-zinc-500">
                                    {meta.helper}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => setActiveItemId(item.id)}
                                  onFocus={() => setActiveItemId(item.id)}
                                  className="block w-full rounded text-left text-base text-zinc-900"
                                >
                                  {item.text}
                                </button>

                                {item.quote ? (
                                  <p className="text-sm text-zinc-700">
                                    <span className="font-medium text-zinc-900">
                                      Client quote
                                      {messages.length > 1 ||
                                      (item.messageLabel &&
                                        item.messageLabel !==
                                          "Original request")
                                        ? ` (${item.messageLabel ?? "Original request"})`
                                        : ""}
                                      :
                                    </span>{" "}
                                    &ldquo;{item.quote}&rdquo;
                                  </p>
                                ) : null}

                                {item.note ? (
                                  <p
                                    className={`text-sm font-medium ${
                                      item.status === "unclear"
                                        ? "text-amber-800"
                                        : "text-zinc-700"
                                    }`}
                                  >
                                    {item.note}
                                  </p>
                                ) : null}

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  {item.status !== "confirmed" ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setActiveItemId(item.id);
                                        setConfirmTarget({
                                          mode: "existing",
                                          itemId: item.id,
                                          slot: item.slot,
                                          label: meta.label,
                                        });
                                      }}
                                      className="min-h-[38px] rounded-lg border border-blue-700 bg-blue-50 px-3 py-1.5 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                                    >
                                      Confirm from request
                                    </button>
                                  ) : null}

                                  <button
                                    type="button"
                                    onClick={() => startEditItem(item)}
                                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                                  >
                                    <Edit2
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>Edit</span>
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => handleDeleteItem(item.id)}
                                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
                                  >
                                    <Trash2
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>Delete</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })
                    )}
                  </ul>
                </section>

                {/* Step 3: Brief and Questions tabs */}
                <section
                  aria-label="Generated brief and client questions"
                  className="rounded-xl border border-[#e4e4e0] bg-white p-4 sm:p-6"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e4e4e0] pb-4">
                    <div
                      role="tablist"
                      aria-label="Send-ready outputs"
                      className="flex items-center gap-2"
                    >
                      <button
                        type="button"
                        role="tab"
                        id="tab-brief"
                        aria-selected={activeTab === "brief"}
                        aria-controls="panel-brief"
                        onClick={() => {
                          setActiveTab("brief");
                          setCopyError(null);
                        }}
                        className={`min-h-[40px] rounded-lg px-4 py-2 text-sm font-semibold ${
                          activeTab === "brief"
                            ? "bg-blue-700 text-white"
                            : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                        }`}
                      >
                        Brief
                      </button>
                      <button
                        type="button"
                        role="tab"
                        id="tab-questions"
                        aria-selected={activeTab === "questions"}
                        aria-controls="panel-questions"
                        onClick={() => {
                          setActiveTab("questions");
                          setCopyError(null);
                        }}
                        className={`min-h-[40px] rounded-lg px-4 py-2 text-sm font-semibold ${
                          activeTab === "questions"
                            ? "bg-blue-700 text-white"
                            : "border border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-50"
                        }`}
                      >
                        Questions ({questions.length})
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopy(activeTab)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-50"
                    >
                      {copiedType === activeTab ? (
                        <>
                          <Check className="h-4 w-4 text-green-700" aria-hidden="true" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" aria-hidden="true" />
                          <span>
                            {activeTab === "brief"
                              ? "Copy brief"
                              : "Copy questions"}
                          </span>
                        </>
                      )}
                    </button>
                  </div>

                  {copyError ? (
                    <p
                      role="alert"
                      className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
                    >
                      {copyError}
                    </p>
                  ) : null}

                  {activeTab === "brief" ? (
                    <div
                      id="panel-brief"
                      role="tabpanel"
                      aria-labelledby="tab-brief"
                      className="mt-5 space-y-5"
                    >
                      <p className="text-sm text-zinc-600">
                        Built strictly from templates and confirmed client
                        quotes. Unconfirmed items read &ldquo;To be
                        confirmed&rdquo;.
                      </p>

                      {briefSections.map((section) => (
                        <div
                          key={section.title}
                          className="rounded-lg border border-zinc-200 bg-[#fafaf9] p-4"
                        >
                          <h3 className="text-base font-semibold text-zinc-900">
                            {section.title}
                          </h3>
                          <dl className="mt-2 space-y-2">
                            {section.lines.map((line) => (
                              <div
                                key={line.label}
                                className="flex flex-col gap-0.5 sm:flex-row sm:gap-2"
                              >
                                <dt className="min-w-[165px] text-sm font-medium text-zinc-600">
                                  {line.label}:
                                </dt>
                                <dd
                                  className={`text-base ${
                                    line.confirmed
                                      ? "font-medium text-zinc-900"
                                      : "text-zinc-600 italic"
                                  }`}
                                >
                                  {line.value}
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div
                      id="panel-questions"
                      role="tabpanel"
                      aria-labelledby="tab-questions"
                      className="mt-5 space-y-4"
                    >
                      <p className="text-sm text-zinc-600">
                        Ranked by impact on scope, deadline, and price.
                      </p>

                      {questions.length === 0 ? (
                        <p className="rounded-lg border border-zinc-200 bg-[#fafaf9] p-4 text-base text-zinc-700">
                          Everything is confirmed — no open questions needed
                          before quoting.
                        </p>
                      ) : (
                        <>
                          <ol className="space-y-3">
                            {visibleQuestions.map((q, idx) => (
                              <li
                                key={q.id}
                                className="rounded-lg border border-zinc-200 bg-[#fafaf9] p-4"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-sm font-semibold text-blue-800">
                                    {idx + 1}. {SLOT_META[q.slot].label}
                                  </span>
                                  <span className="text-xs text-zinc-600">
                                    {q.reason}
                                  </span>
                                </div>
                                <p className="mt-1.5 text-base text-zinc-900">
                                  {q.question}
                                </p>
                              </li>
                            ))}
                          </ol>

                          {questions.length > 5 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setShowAllQuestions((prev) => !prev)
                              }
                              className="min-h-[40px] rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-800 hover:bg-zinc-50"
                            >
                              {showAllQuestions
                                ? "Show top 5 questions"
                                : `Show all ${questions.length} questions`}
                            </button>
                          ) : null}
                        </>
                      )}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}
        </main>
      )}
    </div>
  );
}
