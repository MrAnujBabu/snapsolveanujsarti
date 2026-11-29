import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
vi.mock('@/lib/quiz-timer-preference', () => ({ useQuizTimerPreference: () => ({ seconds: 0 }) }));
vi.mock('@/components/ai-elements/message', () => ({ MessageResponse: ({ children }: { children: React.ReactNode }) => <span>{children}</span> }));
vi.mock('@/lib/transcript-export', () => ({ downloadBlob: vi.fn() }));
vi.mock('@/lib/obsidian-vault', () => ({ chooseObsidianVault: vi.fn(), saveQuestionToObsidianVault: vi.fn() }));
import { downloadBlob } from '@/lib/transcript-export';
import { chooseObsidianVault, saveQuestionToObsidianVault } from '@/lib/obsidian-vault';
import { QuizActions } from '@/components/quiz-actions';
afterEach(async () => { await act(async () => { await Promise.resolve(); }); cleanup(); localStorage.clear(); vi.clearAllMocks(); });
describe('quiz answer commands', () => {
  it('number labels from Settings still submit B for key 2', () => {
    localStorage.setItem('snapsolve.numeric-answer-labels', '1');
    const send = vi.fn(); render(<QuizActions options={['A','B','C','D']} onSend={send} />);
    expect(screen.getByRole('checkbox', { name: 'Answer B' }).textContent).toBe('2');
    fireEvent.keyDown(window, { key: '2' });
    expect(send.mock.calls).toEqual([['B']]);
  });
  it('quiz bar has no duplicate label switch', () => {
    render(<QuizActions options={['A','B','C','D']} onSend={vi.fn()} />);
    expect(screen.queryByRole('switch', { name: 'Number answer labels' })).toBeNull();
  });
  it.each([['1','A'],['2','B'],['3','C'],['4','D']])('key %s selects %s once', (key, answer) => {
    const send = vi.fn(); render(<QuizActions options={['A','B','C','D']} onSend={send} />);
    fireEvent.keyDown(window, { key }); fireEvent.keyDown(window, { key });
    expect(send.mock.calls).toEqual([[answer]]);
  });
  it('ignores typing, modifiers, key repeat and grading', () => {
    const send = vi.fn(); const view = render(<><textarea aria-label="draft" /><QuizActions options={['A']} onSend={send} /></>);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: '1' });
    fireEvent.keyDown(window, { key: '1', metaKey: true });
    fireEvent.keyDown(window, { key: '1', repeat: true });
    view.rerender(<QuizActions options={['A']} disabled onSend={send} />);
    fireEvent.keyDown(window, { key: '1' });
    expect(send).not.toHaveBeenCalled();
  });
  it('changes chat visibility without submitting an AI command', () => {
    const send = vi.fn(); const hide = vi.fn();
    render(<QuizActions options={['A']} onSend={send} onChatHidden={hide} />);
    fireEvent.click(screen.getByRole('switch', { name: 'Hide Chat Widget' }));
    expect(hide).toHaveBeenCalledWith(true);
    expect(send).not.toHaveBeenCalled();
  });
  it.each([['Numpad1', 'End', 'A'], ['Numpad2', 'ArrowDown', 'B'], ['Numpad3', 'PageDown', 'C'], ['Numpad4', 'ArrowLeft', 'D']])('keypad %s with Num Lock off submits its letter', (code, key, answer) => {
    const send = vi.fn(); render(<QuizActions options={['A','B','C','D']} onSend={send} />);
    fireEvent.keyDown(window, { key, code });
    expect(send.mock.calls).toEqual([[answer]]);
  });
  it.each([['Numpad1', '1', 'A'], ['Numpad2', '2', 'B'], ['Numpad3', '3', 'C'], ['Numpad4', '4', 'D']])('keypad %s with Num Lock on submits its letter', (code, key, answer) => {
    const send = vi.fn(); render(<QuizActions options={['A','B','C','D']} onSend={send} />);
    fireEvent.keyDown(window, { key, code });
    expect(send.mock.calls).toEqual([[answer]]);
  });
  it('does not submit when shortcuts are off or settings are open', () => {
    localStorage.setItem('snapsolve.quiz-keyboard', '0');
    const send = vi.fn(); const view = render(<QuizActions options={['B']} onSend={send} />);
    fireEvent.keyDown(window, { key: '2', code: 'Numpad2' });
    expect(send).not.toHaveBeenCalled();
    view.unmount(); localStorage.removeItem('snapsolve.quiz-keyboard');
    render(<><div role="dialog">Settings</div><QuizActions options={['B']} onSend={send} /></>);
    fireEvent.keyDown(window, { key: 'ArrowDown', code: 'Numpad2' });
    expect(send).not.toHaveBeenCalled();
  });
  it('submits an option only once and resets for a new question', () => {
    const send = vi.fn();
    const view = render(<QuizActions options={['A', 'B']} onSend={send} questionKey="one" />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Answer A' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Answer B' }));
    expect(send.mock.calls).toEqual([['A']]);
    view.rerender(<QuizActions options={['A', 'B']} onSend={send} questionKey="two" />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Answer B' }));
    expect(send.mock.calls).toEqual([['A'], ['B']]);
  });
  it('does not send an answer while grading', () => {
    const send = vi.fn();
    render(<QuizActions options={['A']} disabled onSend={send} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Answer A' }));
    expect(send).not.toHaveBeenCalled();
  });
  it('downloads the active question and selected answer as an SVG', () => {
    render(<QuizActions questionText="Earlier feedback\nQ4. Which cells secrete androgens?" options={['A', 'B']} labels={{ A: 'Sertoli cells', B: 'Leydig cells' }} selectedAnswer="B" onSend={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Download question as SVG' }));

    const saved = vi.mocked(downloadBlob).mock.calls[0];
    expect(saved).toBeDefined();
    if (!saved) throw new Error('SVG download was not started');
    expect(saved[0]).toBe('snapsolve-question-4.svg');
    expect(saved[1].type).toBe('image/svg+xml;charset=utf-8');
    expect(saved[1]).toBeInstanceOf(Blob);
  });
  it('saves questions into the editable selected note without downloading a file', async () => {
    vi.mocked(saveQuestionToObsidianVault).mockResolvedValue('Snapsolve bio Quiz.md');
    const view = render(<QuizActions saveToObsidian questionKey="chat-q4" questionText="Earlier feedback\nQ4. Which cells secrete androgens?" options={['A', 'B']} labels={{ A: 'Sertoli cells', B: 'Leydig cells' }} selectedAnswer="B" onSend={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Change Obsidian note' }));
    const noteInput = await screen.findByRole('textbox', { name: 'Obsidian note name' });
    expect(noteInput).toHaveValue('Snapsolve bio Quiz');
    fireEvent.change(noteInput, { target: { value: 'Snapsolve bio Quiz' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save question to Obsidian' }));
    await waitFor(() => expect(saveQuestionToObsidianVault).toHaveBeenCalledTimes(1));
    expect(vi.mocked(saveQuestionToObsidianVault).mock.calls[0]?.[0]).toContain('Q4. Which cells secrete androgens?');
    expect(vi.mocked(saveQuestionToObsidianVault).mock.calls[0]?.[1]).toContain('<svg xmlns="http://www.w3.org/2000/svg"');
    expect(vi.mocked(saveQuestionToObsidianVault).mock.calls[0]?.slice(2)).toEqual(['Snapsolve bio Quiz', 'chat-q4']);
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(await screen.findByRole('status')).toHaveTextContent('Vault me seedha save ho gaya: Snapsolve bio Quiz.md');

    view.rerender(<QuizActions saveToObsidian questionKey="chat-q5" questionText="Q5. The next question?" options={['A']} onSend={vi.fn()} />);
    if (!screen.queryByRole('textbox', { name: 'Obsidian note name' })) {
      fireEvent.click(screen.getByRole('button', { name: 'Change Obsidian note' }));
    }
    expect(await screen.findByRole('textbox', { name: 'Obsidian note name' })).toHaveValue('Snapsolve bio Quiz');
    fireEvent.click(screen.getByRole('button', { name: 'Save question to Obsidian' }));
    await waitFor(() => expect(saveQuestionToObsidianVault).toHaveBeenCalledTimes(2));
    expect(vi.mocked(saveQuestionToObsidianVault).mock.calls[1]?.slice(2)).toEqual(['Snapsolve bio Quiz', 'chat-q5']);

    if (!screen.queryByRole('textbox', { name: 'Obsidian note name' })) {
      fireEvent.click(screen.getByRole('button', { name: 'Change Obsidian note' }));
    }
    fireEvent.change(screen.getByRole('textbox', { name: 'Obsidian note name' }), { target: { value: 'Biology Revision' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save question to Obsidian' }));
    await waitFor(() => expect(saveQuestionToObsidianVault).toHaveBeenCalledTimes(3));
    expect(vi.mocked(saveQuestionToObsidianVault).mock.calls[2]?.slice(2)).toEqual(['Biology Revision', 'chat-q5']);
  });
  it('lets the user choose or change the Obsidian Vault folder', async () => {
    vi.mocked(chooseObsidianVault).mockResolvedValue('My Vault');
    render(<QuizActions saveToObsidian questionText="Q4. Which cells secrete androgens?" options={['A']} onSend={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Choose Obsidian Vault' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Obsidian Vault select ho gaya: My Vault');
  });
  it.each([['Hint', 'hint'], ['Skip', 'skip'], ['Stop quiz', 'stop quiz']])('sends the %s command once', (label, command) => {
    const send = vi.fn();
    render(<QuizActions options={['A']} onSend={send} />);
    fireEvent.click(screen.getByRole('button', { name: label }));
    fireEvent.click(screen.getByRole('button', { name: label }));
    expect(send.mock.calls).toEqual([[command]]);
  });
});
