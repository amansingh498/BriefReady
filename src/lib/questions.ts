import { BriefItem, RankedQuestion, SLOT_META, SlotId } from "./types";
import { ContradictionConflict } from "./contradictions";

const PHOTOS_REGEX =
  /\b(photo|photos|image|images|headshot|headshots|picture|pictures|logo|logos|video|videos|media|tasveer|tasveerein)\b/i;
const COPY_REGEX =
  /\b(text|copy|copywriting|written|writing|wording|articles?|blog\s+posts?|likhai|likhna)\b/i;
const SINGLE_PAGE_EXPLICIT_REGEX = /\b(only|just\s+one|single[\s-]page|one[\s-]page)\b/i;

function makeQuestion(
  slot: SlotId,
  question: string,
  reason: string,
  scopeImpact: number,
  deadlineImpact: number,
  priceImpact: number
): RankedQuestion {
  return {
    id: `q-${slot}-${Math.random().toString(36).slice(2, 6)}`,
    slot,
    question,
    reason,
    scopeImpact,
    deadlineImpact,
    priceImpact,
    score: scopeImpact + deadlineImpact + priceImpact,
  };
}

/**
 * Builds deterministic template-driven client questions from item statuses and quotes,
 * ranked by combined effect on scope, deadline, and price.
 */
export function generateRankedQuestions(
  items: BriefItem[],
  sourceText: string,
  contradictions: ContradictionConflict[] = []
): RankedQuestion[] {
  const questions: RankedQuestion[] = [];
  const bySlot = (slot: SlotId) => items.filter((item) => item.slot === slot);

  // 0. Resolve contradictions first (highest combined impact)
  contradictions.forEach((conflict) => {
    questions.push(
      makeQuestion(
        conflict.slot,
        `You mentioned both "${conflict.quotes[0]}" and "${conflict.quotes[1]}" — which should we follow?`,
        "Resolves conflicting scope or timeline details",
        3,
        3,
        3
      )
    );
  });

  // 1. Possible exclusions (negated statements) need confirmation early
  items.forEach((item) => {
    if (item.note === "Possible exclusion: confirm" && item.quote) {
      questions.push(
        makeQuestion(
          item.slot,
          `You mentioned "${item.quote}" — should we exclude this from scope completely?`,
          "Affects scope and price",
          3,
          1,
          3
        )
      );
    }
  });

  // 2. Deadline / go-live date
  const deadlineItems = bySlot("deadline");
  const hasConfirmedDeadline = deadlineItems.some((i) => i.status === "confirmed");
  if (!hasConfirmedDeadline) {
    const unclearDeadline = deadlineItems.find((i) => i.status === "unclear" && i.quote);
    questions.push(
      makeQuestion(
        "deadline",
        unclearDeadline
          ? `You noted "${unclearDeadline.quote}" — what exact go-live date are you aiming for?`
          : "What is your target go-live date, and is anything fixed around that date?",
        "Drives timeline, scheduling, and rush pricing",
        2,
        3,
        3
      )
    );
  }

  // 3. Budget
  const budgetItems = bySlot("budget");
  const hasConfirmedBudget = budgetItems.some((i) => i.status === "confirmed");
  if (!hasConfirmedBudget) {
    const unclearBudget = budgetItems.find((i) => i.status === "unclear" && i.quote);
    questions.push(
      makeQuestion(
        "budget",
        unclearBudget
          ? `You mentioned "${unclearBudget.quote}" — what budget range works for you?`
          : "What budget range are you targeting for this project?",
        "Aligns scope and options with price",
        2,
        1,
        3
      )
    );
  }

  // 4. Pages (missing or only 1 page confirmed without "single page" qualifier)
  const pageItems = bySlot("pages").filter((i) => i.status !== "missing");
  const confirmedPages = pageItems.filter((i) => i.status === "confirmed");
  if (confirmedPages.length === 0) {
    const unclearPage = pageItems.find((i) => i.quote);
    questions.push(
      makeQuestion(
        "pages",
        unclearPage
          ? `Besides "${unclearPage.quote}", which specific pages or screens do you need?`
          : "Which pages or screens need to be included (for example Home, About, Services)?",
        "Directly determines build scope and price",
        3,
        1,
        2
      )
    );
  } else if (
    confirmedPages.length === 1 &&
    !SINGLE_PAGE_EXPLICIT_REGEX.test(sourceText)
  ) {
    questions.push(
      makeQuestion(
        "pages",
        `Besides "${confirmedPages[0].text}", do you need any other pages (such as Home or About)?`,
        "Clarifies total page count before quoting",
        3,
        1,
        2
      )
    );
  }

  // 5. Content & Responsibilities (e.g. photos provided, but who writes text?)
  const contentItems = bySlot("content").filter((i) => i.status !== "missing");
  const respItems = bySlot("responsibilities").filter((i) => i.status !== "missing");
  const confirmedContentOrRespText = [
    ...contentItems.filter((i) => i.status === "confirmed"),
    ...respItems.filter((i) => i.status === "confirmed"),
  ]
    .map((i) => i.text)
    .join(" ");
  const hasConfirmedResp = respItems.some((i) => i.status === "confirmed");

  if (
    confirmedContentOrRespText &&
    PHOTOS_REGEX.test(confirmedContentOrRespText) &&
    !COPY_REGEX.test(confirmedContentOrRespText)
  ) {
    questions.push(
      makeQuestion(
        "responsibilities",
        "You'll supply photos — who writes the text copy for each page, and when will it be ready?",
        "Copywriting changes price, scope, and launch date",
        2,
        2,
        2
      )
    );
  } else if (
    contentItems.every((i) => i.status !== "confirmed") &&
    !confirmedContentOrRespText
  ) {
    questions.push(
      makeQuestion(
        "content",
        "Who is providing the text, photos, and branding assets, and when will they be ready?",
        "Content delays are a top cause of missed launch dates",
        2,
        2,
        1
      )
    );
  } else if (!hasConfirmedResp) {
    questions.push(
      makeQuestion(
        "responsibilities",
        "Who will handle final approvals, domain/hosting setup, and post-launch updates?",
        "Clarifies team responsibilities and handoff",
        2,
        2,
        1
      )
    );
  }

  // 6. Definition of done
  const doneItems = bySlot("definition_of_done");
  if (!doneItems.some((i) => i.status === "confirmed")) {
    questions.push(
      makeQuestion(
        "definition_of_done",
        "How will we agree the project is finished and ready to sign off?",
        "Prevents open-ended revision rounds",
        3,
        1,
        2
      )
    );
  }

  // 7. Goal
  const goalItems = bySlot("goal");
  if (!goalItems.some((i) => i.status === "confirmed")) {
    const unclearGoal = goalItems.find((i) => i.status === "unclear" && i.quote);
    questions.push(
      makeQuestion(
        "goal",
        unclearGoal
          ? `Could you clarify the main goal behind "${unclearGoal.quote}" and who it is for?`
          : "What is the main goal of this project and who is the target audience?",
        "Defines core scope and priorities",
        3,
        1,
        1
      )
    );
  }

  // 8. Features
  const featureItems = bySlot("features");
  if (!featureItems.some((i) => i.status === "confirmed")) {
    const unclearFeature = featureItems.find((i) => i.status === "unclear" && i.quote);
    questions.push(
      makeQuestion(
        "features",
        unclearFeature
          ? `What specifically should "${unclearFeature.quote}" do?`
          : "Are any specific features needed beyond static pages (e.g. booking, payments, login)?",
        "Interactive features strongly affect price",
        2,
        1,
        2
      )
    );
  }

  // 9. Design / Look & style (ranked after scope/date/budget/pages/copy/signoff when vague)
  const designItems = bySlot("design");
  if (!designItems.some((i) => i.status === "confirmed")) {
    const vagueDesign = designItems.find((i) => i.status === "unclear" && i.quote);
    questions.push(
      makeQuestion(
        "design",
        vagueDesign
          ? `Can you share 2–3 sites you consider "${vagueDesign.quote}" so we align on style?`
          : "Do you have brand guidelines or 2–3 reference sites whose style you like?",
        "Aligns visual direction before design starts",
        2,
        1,
        1
      )
    );
  }

  // Deduplicate by slot and sort highest score first (stable order via slot priority)
  const slotPriority: Record<SlotId, number> = {
    deadline: 1,
    budget: 2,
    pages: 3,
    responsibilities: 4,
    definition_of_done: 5,
    design: 6,
    goal: 7,
    features: 8,
    content: 9,
    constraints: 10,
  };

  const uniqueBySlot = new Map<SlotId, RankedQuestion>();
  for (const q of questions) {
    const existing = uniqueBySlot.get(q.slot);
    if (!existing || q.score > existing.score) {
      uniqueBySlot.set(q.slot, q);
    }
  }

  return Array.from(uniqueBySlot.values()).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (slotPriority[a.slot] ?? 99) - (slotPriority[b.slot] ?? 99);
  });
}

export function formatQuestionsAsText(questions: RankedQuestion[]): string {
  return questions
    .map(
      (q, index) =>
        `${index + 1}. [${SLOT_META[q.slot].label}] ${q.question}`
    )
    .join("\n");
}
