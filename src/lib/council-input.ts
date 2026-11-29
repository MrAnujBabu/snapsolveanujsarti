// Pure helpers: what the council checks for a given assistant message.
import type { UIMessage } from 'ai';
import { isResumeText } from '@/lib/chat-resume';
import { answerableQuiz } from '@/lib/quiz-options';

const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === 'text' ? p.text : '')).join('\n').trim();

function quizQuestionText(message: UIMessage | undefined) {
  const quiz = answerableQuiz(message, true, false);
  if (!quiz) return '';
  const choices = Object.entries(quiz.labels).map(([option, label]) => `(${option}) ${label}`);
  const stem = quiz.text.replace(/\*\*/g, '');
  return [stem, ...choices].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/** Use the rendered quiz stem and choices when building the Google search link. */
export function googleQuestionFor(messages: UIMessage[], index: number): string {
  const current = messages[index];
  if (current?.role === 'assistant') {
    const ownQuizQuestion = quizQuestionText(current);
    if (ownQuizQuestion) return ownQuizQuestion;
  }

  for (let i = index - 1; i >= 0; i--) {
    const message = messages[i];
    if (!message || message.role !== 'user') continue;
    const question = textOf(message);
    if (isResumeText(question)) continue;
    const previousQuizQuestion = quizQuestionText(messages[i - 1]);
    return previousQuizQuestion || question;
  }

  return '';
}

/** The student's question (nearest earlier non-resume user turn) and its photos for one answer. */
export function councilInputFor(messages: UIMessage[], index: number): { question: string; images: string[] } {
  for (let i = index - 1; i >= 0; i--) {
    const m = messages[i];
    if (!m || m.role !== 'user') continue;
    const text = textOf(m);
    if (isResumeText(text)) continue;
    const images = m.parts
      .filter((p): p is Extract<typeof p, { type: 'file' }> => p.type === 'file' && !!p.mediaType?.startsWith('image/') && p.url.startsWith('data:image/'))
      .map((p) => p.url)
      .slice(0, 2);
    return { question: text || 'Solve the question in the attached photo.', images };
  }
  return { question: '', images: [] };
}

/** The full answer text, including any continuation turns after a pause/resume. */
export function answerTextFor(messages: UIMessage[], index: number): string {
  const m = messages[index];
  return m ? textOf(m) : '';
}

/** Auto-check only substantial answers (skip one-line acknowledgements). */
export function isWorthChecking(answer: string) {
  return answer.replace(/\s+/g, ' ').trim().length >= 160;
}
