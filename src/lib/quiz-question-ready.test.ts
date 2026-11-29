import { describe, expect, it } from 'vitest';
import type { UIMessage } from 'ai';
import { answerableQuiz } from './quiz-options';
import { googleQuestionFor } from './council-input';
import { googleSearchUrl } from './answer-sources';

const question: UIMessage = {
  id: 'question-two', role: 'assistant',
  parts: [{ type: 'text', text: 'Powerhouse?\n(A) Nucleus\n(B) Mitochondria\n(C) Ribosome\n(D) Golgi\n<!--quiz {"options":["A","B","C","D"]}-->' }],
};

describe('text quiz answer readiness', () => {
  it('waits until generation finishes before making A–D answerable', () => {
    expect(answerableQuiz(question, true, true)).toBeNull();
    const ready = answerableQuiz(question, true, false);
    expect(ready?.options).toEqual(['A', 'B', 'C', 'D']);
    expect(ready?.labels['B']).toBe('Mitochondria');
    expect(ready?.text).toBe('Powerhouse?');
  });

  it('a preceding A answer cannot become the selection of the next question', () => {
    const answer: UIMessage = { id: 'answer-one', role: 'user', parts: [{ type: 'text', text: 'A' }] };
    expect(answerableQuiz(answer, true, false)).toBeNull();
    expect(answerableQuiz(question, true, false)?.id).toBe('question-two');
    expect(answerableQuiz(question, true, false)).not.toHaveProperty('selectedAnswer');
  });

  it('quiz OFF keeps answer controls closed', () => {
    expect(answerableQuiz(question, false, false)).toBeNull();
  });

  it('searches the full quiz question and choices before and after a selected answer', () => {
    const quiz: UIMessage = {
      id: 'full-question', role: 'assistant',
      parts: [{ type: 'text', text: 'Q3. Which organelle is called the powerhouse of the cell?\n(A) Nucleus\n(B) Mitochondria\n(C) Ribosome\n(D) Golgi\n<!--quiz {"options":["A","B","C","D"]}-->' }],
    };
    const answer: UIMessage = { id: 'picked-answer', role: 'user', parts: [{ type: 'text', text: 'B' }] };
    const feedback: UIMessage = { id: 'answer-feedback', role: 'assistant', parts: [{ type: 'text', text: 'Correct — mitochondria are the powerhouse of the cell.' }] };
    const expected = 'Q3. Which organelle is called the powerhouse of the cell? (A) Nucleus (B) Mitochondria (C) Ribosome (D) Golgi';

    expect(googleQuestionFor([quiz], 0)).toBe(expected);
    expect(googleQuestionFor([quiz, answer, feedback], 2)).toBe(expected);
    const search = new URL(googleSearchUrl(googleQuestionFor([quiz, answer, feedback], 2), 'NCERT Class 12 Biology'));
    expect(search.searchParams.get('q')).toBe(`NCERT Class 12 Biology ${expected}`);
  });

  it('searches only the latest quiz question and its options, excluding prior feedback and explanations', () => {
    const feedbackWithNextQuiz: UIMessage = {
      id: 'feedback-with-next-quiz', role: 'assistant',
      parts: [{ type: 'text', text: `NCERT ❌ Wrong — right answer: (A)
<details><summary>Explanation</summary>
Sahi pairing: Trap: Tapetum ko endosperm se jodna — tapetum anther ka hissa hai.
(A) Old explanation pairing A
(B) Old explanation pairing B
(C) Old explanation pairing C
(D) Old explanation pairing D
NCERT reference: Class 12 Biology → Ch 1 → Page/paragraph: not verified for this edition.
Score: 0/3
**Q4.** Manav male mein Sertoli cells aur Leydig cells ke baare mein kaunsa kathan sahi hai?
(A) Sertoli cells support sperm development
(B) Leydig cells release androgens
(C) Sertoli cells form the blood-testis barrier
(D) Leydig cells support developing sperm
<!--quiz {"options":["A","B","C","D"]}-->` }],
    };
    const expected = 'Q4. Manav male mein Sertoli cells aur Leydig cells ke baare mein kaunsa kathan sahi hai? (A) Sertoli cells support sperm development (B) Leydig cells release androgens (C) Sertoli cells form the blood-testis barrier (D) Leydig cells support developing sperm';

    const search = new URL(googleSearchUrl(googleQuestionFor([feedbackWithNextQuiz], 0), 'NCERT Class 12 Biology'));
    const query = search.searchParams.get('q') ?? '';
    expect(query).toBe(`NCERT Class 12 Biology ${expected}`);
    expect(query).not.toContain('Wrong');
    expect(query).not.toContain('Trap:');
    expect(query).not.toContain('Page/paragraph');

    const parsedQuiz = answerableQuiz(feedbackWithNextQuiz, true, false);
    expect(parsedQuiz?.text).toBe('**Q4.** Manav male mein Sertoli cells aur Leydig cells ke baare mein kaunsa kathan sahi hai?');
    expect(parsedQuiz?.labels).toEqual({
      A: 'Sertoli cells support sperm development',
      B: 'Leydig cells release androgens',
      C: 'Sertoli cells form the blood-testis barrier',
      D: 'Leydig cells support developing sperm',
    });
  });

  it('does not turn old explanation choices into a new quiz when the new question has no options', () => {
    const malformedQuestion: UIMessage = {
      id: 'missing-new-options', role: 'assistant',
      parts: [{ type: 'text', text: `Earlier explanation:
(A) Old pairing A
(B) Old pairing B
(C) Old pairing C
(D) Old pairing D
Score: 0/3
**Q5.** Which cells support developing sperm?
<!--quiz {"options":["A","B","C","D"]}-->` }],
    };

    expect(answerableQuiz(malformedQuestion, true, false)).toBeNull();
  });
});