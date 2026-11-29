import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { VoiceSamples } from '@/components/voice-samples';

beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('keeps play and download disabled until the missing sample audio is restored', () => {
  render(<VoiceSamples />);
  const play = screen.getByRole('button', { name: 'Play Indian teacher sample' });
  const download = screen.getByRole('button', { name: 'Download Indian teacher sample' });
  expect(play).toBeDisabled();
  expect(download).toBeDisabled();
  fireEvent.click(play);
  expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
});