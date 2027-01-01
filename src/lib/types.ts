export const MAX_INPUT_CHARS = 4000;

export const CORE_SLOTS = [
  "goal",
  "pages",
  "features",
  "content",
  "design",
  "deadline",
  "budget",
  "responsibilities",
  "definition_of_done",
] as const;

export const ALL_SLOTS = [...CORE_SLOTS, "constraints"] as const;

export type CoreSlotId = (typeof CORE_SLOTS)[number];
export type SlotId = (typeof ALL_SLOTS)[number];
export type ItemStatus = "confirmed" | "unclear" | "missing";
export type ItemSource =
  | "ai"
  | "rule"
  | "manual_quote"
  | "manual_typed"
  | "example";

export interface SlotMeta {
  id: SlotId;
  label: string;
  helper: string;
  required: boolean;
}

export const SLOT_META: Record<SlotId, SlotMeta> = {
  goal: {
    id: "goal",
    label: "Project goal",
    helper: "What is being built and who it is for",
    required: true,
  },
  pages: {
    id: "pages",
    label: "Pages & screens",
    helper: "Named pages, views, or sections",
    required: true,
  },
  features: {
    id: "features",
    label: "Features",
    helper: "Interactive tools, forms, or integrations",
    required: true,
  },
  content: {
    id: "content",
    label: "Content & assets",
    helper: "Text, photos, branding, and who supplies them",
    required: true,
  },
  design: {
    id: "design",
    label: "Look & style",
    helper: "Visual direction, references, or brand rules",
    required: true,
  },
  deadline: {
    id: "deadline",
    label: "Timeline & deadline",
    helper: "Target launch date or key milestones",
    required: true,
  },
  budget: {
    id: "budget",
    label: "Budget",
    helper: "Budget range, cap, or pricing expectations",
    required: true,
  },
  responsibilities: {
    id: "responsibilities",
    label: "Responsibilities",
    helper: "Who handles copy, approvals, hosting, and updates",
    required: true,
  },
  definition_of_done: {
    id: "definition_of_done",
    label: "Definition of done",
    helper: "What counts as finished and ready to sign off",
    required: true,
  },
  constraints: {
    id: "constraints",
    label: "Constraints",
    helper: "Platform limits, compliance, or must-not-haves",
    required: false,
  },
};

export interface ClientMessage {
  id: string;
  label: string;
  rawText: string;
  maskedText: string;
  createdAt: string;
}

export interface MergeChangeEntry {
  id: string;
  messageId: string;
  messageLabel: string;
  slot: SlotId;
  action: "confirmed" | "added" | "flagged_unclear";
  previousStatus: ItemStatus | null;
  newStatus: ItemStatus;
  previousText: string | null;
  newText: string;
  quote: string | null;
  timestamp: string;
}

export interface ReplyUndoSnapshot {
  messageId: string;
  messageLabel: string;
  previousItems: BriefItem[];
  previousMessages: ClientMessage[];
  previousHistory: MergeChangeEntry[];
}

export interface BriefItem {
  id: string;
  slot: SlotId;
  status: ItemStatus;
  text: string;
  quote: string | null;
  start: number | null;
  end: number | null;
  source: ItemSource;
  note?: string;
  messageId?: string;
  messageLabel?: string;
}

export interface RankedQuestion {
  id: string;
  slot: SlotId;
  question: string;
  reason: string;
  scopeImpact: number;
  deadlineImpact: number;
  priceImpact: number;
  score: number;
}

export interface BriefSection {
  title: string;
  lines: Array<{
    label: string;
    value: string;
    confirmed: boolean;
  }>;
}

export type AnalysisMode = "ai" | "rules-only" | "saved-example";

export interface AnalysisSession {
  rawInput: string;
  maskedInput: string;
  mode: AnalysisMode;
  modeNotice?: string;
  items: BriefItem[];
  messages?: ClientMessage[];
  changeHistory?: MergeChangeEntry[];
  replyUndoStack?: ReplyUndoSnapshot[];
  updatedAt: string;
}
