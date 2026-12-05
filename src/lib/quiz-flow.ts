export type QuizPhase = "start" | "grade" | "next";

export const QUIZ_NEXT_MESSAGE = "Continue with the next question. (SnapSolve internal quiz step)";

const OPTION_REPLY = /^(?:(?:answer|option)\s*[:=]?\s*)?\(?[A-D]\)?[.!]?$/i;

export function isQuizOptionReply(text: string): boolean {
  return OPTION_REPLY.test(text.trim());
}

export function isInternalQuizContinuation(text: string): boolean {
  return text.trim() === QUIZ_NEXT_MESSAGE;
}

export function resolveQuizPhase(mode: "quiz" | "solve", text: string | null, hasCurrentQuestion: boolean, requestedPhase?: QuizPhase): QuizPhase | undefined {
  if (mode !== "quiz") return undefined;
  if (requestedPhase) return requestedPhase;
  return text && hasCurrentQuestion && isQuizOptionReply(text) ? "grade" : undefined;
}

export function getQuizPhaseInstruction(phase?: QuizPhase): string {
  if (phase === "grade") {
    return `\n\n## Required quiz stage: feedback only\nGrade only the current question answered in the latest student message. Start with ✅ Correct or ❌ Wrong and state the right option and answer. Give a brief 2–4 line NCERT-based reason and the common trap, then write the hidden revision-card tag and the running score. This is a separate feedback message: do not generate, mention, or start the next question, and do not add a quiz-options tag. End after the score.`;
  }

  if (phase === "next") {
    return `\n\n## Required quiz stage: next question only\nThe previous answer's verdict, correct answer, reason, revision card, and score have already been shown in the immediately preceding assistant message. Do not grade or explain that answer again. Ask exactly one new question with its four options, continue the question numbering, and finish with the quiz-options tag. Do not include an answer key or explanation for this new question.`;
  }

  if (phase === "start") {
    return `\n\n## Required quiz stage: start\nStart the quiz with exactly one first question and its four options. Do not include an answer key or explanation.`;
  }

  return "";
}