import { describe, expect, it } from "vitest";
import { isInternalQuizContinuation, isQuizOptionReply, QUIZ_NEXT_MESSAGE, resolveQuizPhase } from "@/lib/quiz-flow";

describe("quiz feedback sequence", () => {
  it.each(["A", "B", "C", "D", "(B)", "Answer: B", "option D"])("recognizes option reply %s as a quiz answer", (reply) => {
    expect(isQuizOptionReply(reply)).toBe(true);
    expect(resolveQuizPhase("quiz", reply, true)).toBe("grade");
  });

  it.each(["hint", "skip", "stop quiz", "continue"])("does not grade the command %s", (reply) => {
    expect(isQuizOptionReply(reply)).toBe(false);
    expect(resolveQuizPhase("quiz", reply, true)).toBeUndefined();
  });

  it("does not grade an option unless a quiz question is open", () => {
    expect(resolveQuizPhase("quiz", "B", false)).toBeUndefined();
  });

  it("keeps quiz phase requests out of ordinary doubt solving", () => {
    expect(resolveQuizPhase("solve", "B", true, "grade")).toBeUndefined();
  });

  it("preserves explicit quiz stages", () => {
    expect(resolveQuizPhase("quiz", "start quiz", false, "start")).toBe("start");
    expect(resolveQuizPhase("quiz", QUIZ_NEXT_MESSAGE, false, "next")).toBe("next");
  });

  it("marks only the app-generated continuation message as internal", () => {
    expect(isInternalQuizContinuation(QUIZ_NEXT_MESSAGE)).toBe(true);
    expect(isInternalQuizContinuation("Continue with the next question.")).toBe(false);
  });
});