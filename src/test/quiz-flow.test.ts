import { describe, expect, it } from "vitest";
import { getQuizPhaseInstruction, isInternalQuizContinuation, isQuizOptionReply, QUIZ_NEXT_MESSAGE } from "@/lib/quiz-flow";

describe("quiz feedback sequence", () => {
  it.each(["A", "B", "C", "D", "(B)", "Answer: B", "option D"])("recognizes option reply %s as a quiz answer", (reply) => {
    expect(isQuizOptionReply(reply)).toBe(true);
  });

  it.each(["hint", "skip", "stop quiz", "continue"])("does not treat %s as an option reply", (reply) => {
    expect(isQuizOptionReply(reply)).toBe(false);
  });

  it("requires verdict, correct answer, reason, and score before any next question", () => {
    const instruction = getQuizPhaseInstruction("grade");
    expect(instruction).toContain("✅ Correct or ❌ Wrong");
    expect(instruction).toContain("right option and answer");
    expect(instruction).toContain("2–4 line NCERT-based reason");
    expect(instruction).toContain("running score");
    expect(instruction).toContain("do not generate, mention, or start the next question");
  });

  it("asks for only the next question after feedback has already appeared", () => {
    const instruction = getQuizPhaseInstruction("next");
    expect(instruction).toContain("already been shown");
    expect(instruction).toContain("Ask exactly one new question");
    expect(instruction).toContain("Do not grade or explain that answer again");
  });

  it("marks only the app-generated continuation message as hidden", () => {
    expect(isInternalQuizContinuation(QUIZ_NEXT_MESSAGE)).toBe(true);
    expect(isInternalQuizContinuation("Continue with the next question.")).toBe(false);
  });
});