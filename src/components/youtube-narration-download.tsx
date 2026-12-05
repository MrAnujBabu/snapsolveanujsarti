import { useEffect, useRef, useState } from 'react';
import { Loader2, Square } from 'lucide-react';
import { Download } from '@/components/attached-svg-icons';
import { Button } from '@/components/ui/button';
import { type YouTubeVoiceEngine } from '@/lib/youtube-speech';
import { fetchDubAudio } from '@/lib/youtube-audio';
import { encodeWav } from '@/lib/record-wav';
import { SPEECH_SAMPLE_RATE } from '@/lib/stream-speech';
import { narrationWav, deliverNarration, mapInOrder, NARRATION_PARALLEL, withPieceRetry } from '@/lib/youtube-download';
import { downloadBlob } from '@/lib/transcript-export';
import { splitForSpeech } from '@/lib/youtube-hindi';
import type { SarvamVoice } from '@/lib/sarvam-speech';
import { listNarrationAudio, saveNarrationAudio, textFingerprint } from '@/lib/youtube-study-store';

/** `audioKey` is the library key: finished audio is kept on the device under it. `request` starts preparation once (library Download tap). */
export function YouTubeNarrationDownload({ text, voice, voiceEngine, videoId, disabled, onBusyChange, audioKey, request, onRequestHandled, onSaved }: {
  text: string; voice: SarvamVoice; voiceEngine?: YouTubeVoiceEngine; videoId: string | null | undefined; disabled: boolean; onBusyChange(value: boolean): void;
  audioKey?: string | null; request?: boolean; onRequestHandled?(): void; onSaved?(): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [checkedFor, setCheckedFor] = useState('');
  const signature = `${audioKey ?? ''}|${textFingerprint(text)}|${voice}|${voiceEngine ?? 'sarvam'}`;
  const [busy, setBusy] = useState(false), [progress, setProgress] = useState('');
  const [audio, setAudio] = useState<Blob | null>(null), [error, setError] = useState('');
  const operation = useRef<AbortController | null>(null);
  // Finished pieces for the current text/voice: a failed or stopped run continues from here instead of paying again.
  const madeParts = useRef<{ signature: string; parts: Map<number, Blob> }>({ signature: '', parts: new Map() });
  const [audioUrl, setAudioUrl] = useState(''), [framed, setFramed] = useState(false);
  useEffect(() => { try { setFramed(window.self !== window.top); } catch { setFramed(true); } }, []);
  useEffect(() => { if (!audio) { setAudioUrl(''); return; } const url = URL.createObjectURL(audio); setAudioUrl(url); return () => URL.revokeObjectURL(url); }, [audio]);
  useEffect(() => {
    operation.current?.abort(); setAudio(null); setError(''); setProgress(''); setCheckedFor('');
    let dead = false;
    const hash = textFingerprint(text), engine = voiceEngine ?? 'sarvam';
    void (audioKey ? listNarrationAudio().catch(() => []) : Promise.resolve([])).then(all => {
      if (dead) return;
      const hit = all.find(a => a.key === audioKey && a.textHash === hash && a.voice === voice && a.engine === engine);
      if (hit) { setAudio(hit.blob); setProgress(`इस phone में saved · ${(hit.blob.size / 1048576).toFixed(1)} MB`); }
      setCheckedFor(signature);
    });
    return () => { dead = true; };
  }, [signature]); // eslint-disable-line react-hooks/exhaustive-deps
  // Library Download tap: show this section and start preparing once, unless the audio is already saved.
  useEffect(() => {
    if (!request || checkedFor !== signature) return;
    onRequestHandled?.();
    box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (!audio && !operation.current && text.trim()) void prepare();
  }, [request, checkedFor, signature]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => operation.current?.abort(), []);

  async function prepare() {
    const controller = new AbortController(); operation.current = controller;
    setBusy(true); onBusyChange(true); setError(''); setAudio(null);
    let context: AudioContext | undefined;
    try {
      context = new AudioContext({ sampleRate: SPEECH_SAMPLE_RATE });
      const pieces = splitForSpeech(text), ctx = context;
      if (madeParts.current.signature !== signature) madeParts.current = { signature, parts: new Map() };
      const made = madeParts.current.parts, already = made.size;
      setProgress(`Audio तैयार हो रही है · ${already}/${pieces.length}`);
      // Several pieces are made at once (each only once, joined in order) so long videos finish much faster.
      // A cut-off stream retries only that piece; finished pieces are kept even if another one fails.
      const parts = await mapInOrder(pieces, NARRATION_PARALLEL, async (piece, i) => {
        const saved = made.get(i);
        if (saved) return saved;
        controller.signal.throwIfAborted();
        const buffer = await withPieceRetry(() => fetchDubAudio(piece, voice, ctx, controller.signal, voiceEngine), controller.signal);
        const part = encodeWav([buffer.getChannelData(0)], SPEECH_SAMPLE_RATE).slice(44);
        if (madeParts.current.parts === made) made.set(i, part);
        return part;
      }, () => { if (!controller.signal.aborted) setProgress(`Audio तैयार हो रही है · ${made.size}/${pieces.length}`); });
      const blob = await narrationWav(parts); controller.signal.throwIfAborted();
      if (operation.current === controller) {
        const name = `snapsolve-hindi-${videoId ?? 'transcript'}.wav`;
        setAudio(blob); setProgress(`${(blob.size / 1048576).toFixed(1)} MB · WAV · Download शुरू हो गई`);
        // One tap is enough: the finished file saves itself; the button below stays for another copy or sharing.
        try { downloadBlob(name, blob); } catch { setProgress(`${(blob.size / 1048576).toFixed(1)} MB · WAV · अब Download दबाएँ`); }
        if (audioKey) void saveNarrationAudio({ key: audioKey, savedAt: Date.now(), textHash: textFingerprint(text), voice, engine: voiceEngine ?? 'sarvam', blob }).then(() => onSaved?.()).catch(() => {});
      }
    } catch (failure) {
      const kept = madeParts.current.signature === signature ? madeParts.current.parts.size : 0;
      if (!controller.signal.aborted) setError(`${failure instanceof Error ? failure.message : 'Audio तैयार नहीं हुई।'}${kept ? ` ${kept} हिस्से बन चुके हैं — दोबारा दबाने पर सिर्फ़ बाकी बनेंगे।` : ''}`);
      setProgress('');
    } finally {
      await context?.close().catch(() => {});
      if (operation.current === controller) { operation.current = null; setBusy(false); onBusyChange(false); }
    }
  }

  return <div ref={box} id="hindi-audio-download" className="mt-5 scroll-mt-20 space-y-2 border-t pt-4">
    <div className="flex flex-wrap items-center gap-3">
      {busy ? <>
        <Loader2 className="size-4 animate-spin text-primary" />
        <Button size="icon" variant="outline" aria-label="Cancel audio download preparation" title="Cancel" onClick={() => operation.current?.abort()}><Square className="size-4" /></Button>
      </> : audio ? <Button disabled={disabled} onClick={() => void deliverNarration(audio, `snapsolve-hindi-${videoId ?? 'transcript'}.wav`).catch(() => setError('Audio save नहीं हुई। दोबारा कोशिश करें।'))}><Download className="size-4" />Hindi audio phone में download करो</Button>
        : <Button variant="outline" disabled={disabled || !text.trim()} onClick={() => void prepare()}><Download className="size-4" />Download के लिए audio बनाओ</Button>}
      <span role="status" className="text-xs text-muted-foreground">{progress}</span>
      {!audio && !busy && <span className="text-xs text-muted-foreground">Voice generation credits लागू</span>}
    </div>
    {audioUrl && <audio controls src={audioUrl} className="w-full" />}
    {audioUrl && framed && <p className="text-xs text-muted-foreground">Editor preview में browser download रोक देता है। App को नए tab में खोलें (या published link) — वहाँ Download काम करेगा।</p>}
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </div>;
}