"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Edit3 } from "lucide-react";
import { BriefItem } from "@/lib/types";

interface SelectionSpan {
  quote: string;
  start: number;
  end: number;
}

interface OriginalRequestPanelProps {
  text: string;
  activeItem: BriefItem | null;
  isConfirmMode: boolean;
  confirmLabel?: string;
  onConfirmSelection: (selection: SelectionSpan) => void;
  onCancelConfirm: () => void;
  onEditSourceInput: () => void;
}

export function OriginalRequestPanel({
  text,
  activeItem,
  isConfirmMode,
  confirmLabel,
  onConfirmSelection,
  onCancelConfirm,
  onEditSourceInput,
}: OriginalRequestPanelProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [selection, setSelection] = useState<SelectionSpan | null>(null);
  const [selectionError, setSelectionError] = useState<string | null>(null);

  const markRef = useRef<HTMLElement | null>(null);
  const selectTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const effectiveMobileOpen = isConfirmMode || mobileOpen;

  useEffect(() => {
    if (isConfirmMode) {
      setSelection(null);
      setSelectionError(null);
      setMobileOpen(true);
      selectTextareaRef.current?.focus();
    }
  }, [isConfirmMode]);

  useEffect(() => {
    if (
      !isConfirmMode &&
      activeItem &&
      activeItem.start !== null &&
      activeItem.end !== null &&
      markRef.current
    ) {
      markRef.current.scrollIntoView({
        block: "nearest",
        behavior: "auto",
      });
    }
  }, [activeItem, isConfirmMode]);

  function handleReadSelection() {
    const el = selectTextareaRef.current;
    if (!el) return;
    let start = el.selectionStart ?? 0;
    let end = el.selectionEnd ?? 0;
    if (start === end) {
      setSelection(null);
      return;
    }

    while (start < end && /\s/.test(text[start])) {
      start += 1;
    }
    while (end > start && /\s/.test(text[end - 1])) {
      end -= 1;
    }

    if (end <= start) {
      setSelection(null);
      return;
    }

    setSelection({
      quote: text.slice(start, end),
      start,
      end,
    });
    setSelectionError(null);
  }

  function handleConfirmClick() {
    if (!selection) {
      setSelectionError(
        "Highlight the exact words in the box below first, then click Confirm quote."
      );
      return;
    }
    onConfirmSelection(selection);
    setSelection(null);
    setSelectionError(null);
  }

  const hasActiveSpan =
    !isConfirmMode &&
    activeItem !== null &&
    activeItem.start !== null &&
    activeItem.end !== null &&
    activeItem.start >= 0 &&
    activeItem.end <= text.length &&
    activeItem.start < activeItem.end;

  const startPos = hasActiveSpan ? (activeItem!.start as number) : 0;
  const endPos = hasActiveSpan ? (activeItem!.end as number) : 0;
  const lineEstimate = Math.min(16, Math.max(6, text.split("\n").length + 3));

  return (
    <section
      aria-label="Original client request"
      className="rounded-xl border border-[#e4e4e0] bg-white p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-zinc-900">
            Original request
          </h2>
          <p className="text-sm text-zinc-600">
            {isConfirmMode
              ? "Select words below to confirm this item"
              : "Select or hover any item on the right to highlight its quote"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isConfirmMode && (
            <button
              type="button"
              onClick={onEditSourceInput}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              <span>Edit text</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={effectiveMobileOpen}
            className="inline-flex min-h-[40px] items-center gap-1 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50 lg:hidden"
          >
            <span>{effectiveMobileOpen ? "Hide" : "Show"}</span>
            {effectiveMobileOpen ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      <div
        className={`mt-4 ${effectiveMobileOpen ? "block" : "hidden lg:block"}`}
      >
        {isConfirmMode ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-950">
              <p className="font-semibold">
                Select the words in the request that prove this
                {confirmLabel ? ` (${confirmLabel})` : ""}
              </p>
              <p className="mt-1 text-blue-900">
                Highlight a phrase in the text box below using your mouse,
                finger, or Shift+Arrow keys.
              </p>
            </div>

            <textarea
              ref={selectTextareaRef}
              readOnly
              value={text}
              rows={lineEstimate}
              aria-label="Select the words in the request that prove this"
              onSelect={handleReadSelection}
              onMouseUp={handleReadSelection}
              onKeyUp={handleReadSelection}
              onTouchEnd={handleReadSelection}
              className="w-full rounded-lg border border-blue-400 bg-white p-3.5 text-base leading-relaxed text-zinc-900 selection:bg-blue-200 selection:text-zinc-950"
            />

            {selection ? (
              <p className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-sm text-zinc-800">
                Selected phrase:{" "}
                <span className="font-semibold">&ldquo;{selection.quote}&rdquo;</span>
              </p>
            ) : null}

            {selectionError ? (
              <p role="alert" className="text-sm font-medium text-red-700">
                {selectionError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleConfirmClick}
                className="min-h-[44px] rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Confirm quote
              </button>
              <button
                type="button"
                onClick={onCancelConfirm}
                className="min-h-[44px] rounded-lg border border-zinc-300 bg-white px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-y-auto rounded-lg border border-zinc-200 bg-[#fafaf9] p-4 text-base leading-relaxed whitespace-pre-wrap text-zinc-900">
            {hasActiveSpan ? (
              <>
                {text.slice(0, startPos)}
                <mark
                  ref={markRef}
                  className="box-decoration-clone rounded bg-blue-100 px-1 py-0.5 text-zinc-950 ring-1 ring-blue-600"
                >
                  {text.slice(startPos, endPos)}
                </mark>
                {text.slice(endPos)}
              </>
            ) : (
              text
            )}
          </div>
        )}
      </div>
    </section>
  );
}
