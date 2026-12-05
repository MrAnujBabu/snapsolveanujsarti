import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2, Play, Square, Pause, Languages, Volume2, VolumeX } from 'lucide-react';
import { AudioLines, ChevronDown } from '@/components/attached-svg-icons';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { speechState, type YouTubeVoiceEngine } from '@/lib/youtube-speech';
import { SPEECH_SAMPLE_RATE } from '@/lib/stream-speech';
import { fetchDubAudio } from '@/lib/youtube-audio';
import { dubSpeechText, isRepeatedLine } from '@/lib/repeated-line';
import { runDubPlayback, type DubPlayer } from '@/lib/youtube-dub-sync';
import { htmlMediaDubPlayer } from '@/lib/html-media-player';
import type { DubSegment } from '@/lib/youtube-hindi';
import type { SarvamVoice } from '@/lib/sarvam-speech';
import { spokenWords, spokenWordCount } from '@/lib/word-highlight';

/**
 * Karaoke-style caption: spoken words turn primary, the word being spoken is marked.
 * The mark only changes colour/background (no padding or weight), so lines never re-wrap word by word.
 */
const SpokenCaption = memo(function SpokenCaption({ text, spoken, className }: { text: string; spoken: number; className?: string }) {
  const words = useMemo(() => spokenWords(text), [text]);
  return <span className={className}>{words.map((word, i) =>
    <span key={i} className={i < spoken ? 'text-primary' : i === spoken ? 'rounded-sm bg-primary/15 text-primary' : undefined}>{word} </span>)}</span>;
});

/** One transcript row; only the playing row re-renders as words are spoken. */
const TranscriptRow = memo(function TranscriptRow({ start, hindi, index, current, spoken, ready, original, onPlay }: {
  start: number; hindi: string; index: number; current: boolean; spoken: number; ready: boolean; original?: string | undefined; onPlay(index: number): void;
}) {
  return <li>
    <Button variant="ghost" disabled={!ready} onClick={() => onPlay(index)} data-current={current}
      className="h-auto w-full items-start justify-start gap-3 rounded-none border-l-2 border-transparent px-4 py-3 text-left whitespace-normal transition-none data-[current=true]:border-primary data-[current=true]:bg-accent">
      <span className="mt-0.5 shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] text-primary tabular-nums">{formatTime(start)}</span>
      <span className="min-w-0 space-y-1">
        {hindi.trim()
          ? <SpokenCaption text={hindi} spoken={current ? spoken : -1} className="block text-sm leading-relaxed text-foreground" />
          : <span className="flex items-center gap-2 text-sm text-muted-foreground"><Languages className="size-3.5 text-primary" />समझा रहा हूँ…</span>}
        {original !== undefined && <span className="block text-xs leading-relaxed text-muted-foreground">{original}</span>}
      </span>
    </Button>
  </li>;
});

/** Device choice: with the voice off, playback only follows the Hindi text and never asks for speech (no voice credits). */
const DUB_VOICE_KEY = 'snapsolve.youtube-dub-voice';
export function readDubVoiceOn() { try { return localStorage.getItem(DUB_VOICE_KEY) !== 'off'; } catch { return true; } }
function saveDubVoiceOn(on: boolean) { try { localStorage.setItem(DUB_VOICE_KEY, on ? 'on' : 'off'); } catch { /* keep */ } }

type YTPlayer = DubPlayer & { destroy(): void };
declare global { interface Window { YT?: { Player: new (el: HTMLElement, o: object) => YTPlayer }; onYouTubeIframeAPIReady?: () => void } }

let apiPromise: Promise<void> | null = null;
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve();
  apiPromise ??= new Promise<void>(resolve => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
  });
  return apiPromise;
}

export function formatTime(sec: number) {
  const t = Math.floor(sec); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`;
}

const tick = () => new Promise(resolve => setTimeout(resolve, 250));

/**
 * Plays the Hindi voice-over in sync with a YouTube video or any HTML5 video/audio file.
 * Segments may still be filling in (live interpretation); playback waits at a segment whose
 * Hindi is not ready yet, so long podcasts can start before the whole interpretation finishes.
 */
export function YouTubeDub({ videoId, mediaSrc, mediaFallbackSrc, segments, original, voice, voiceEngine, onRunningChange }: {
  videoId?: string | null; mediaSrc?: string | null; mediaFallbackSrc?: string | null;
  segments: DubSegment[]; original?: string[]; voice: SarvamVoice; voiceEngine?: YouTubeVoiceEngine; onRunningChange?: (value: boolean) => void;
}) {
  const host = useRef<HTMLDivElement>(null), video = useRef<HTMLVideoElement>(null), player = useRef<DubPlayer | null>(null);
  const timestamps = useRef<HTMLOListElement>(null);
  const stopRef = useRef<() => void>(() => {}), generation = useRef(0);
  const intentPaused = useRef(false), holding = useRef(false);
  const buffers = useRef(new Map<number, AudioBuffer>());
  const latest = useRef(segments); latest.current = segments;
  const [ready, setReady] = useState(false), [running, setRunning] = useState(false);
  const [paused, setPaused] = useState(false), [status, setStatus] = useState('');
  const [current, setCurrent] = useState(-1), [error, setError] = useState('');
  const [spokenCount, setSpokenCount] = useState(0);
  const [showOriginal, setShowOriginal] = useState(false);
  const [voiceOn, setVoiceOn] = useState(true);
  const voiceOnRef = useRef(true); voiceOnRef.current = voiceOn;
  const currentRef = useRef(-1); currentRef.current = current;
  useEffect(() => { setVoiceOn(readDubVoiceOn()); }, []);
  const [transcriptOpen, setTranscriptOpen] = useState(true);
  const transcriptId = useId();
  const [src, setSrc] = useState(mediaSrc ?? null);
  const [provider, setProvider] = useState('Sarvam · Bulbul v4-flash');
  const timeline = `${videoId ?? mediaSrc ?? ''}|${segments.length}|${segments[0]?.start ?? 0}|${segments.at(-1)?.end ?? 0}`;
  const readyCount = useMemo(() => segments.filter(s => s.hindi.trim()).length, [segments]);

  useEffect(() => { onRunningChange?.(running); }, [running, onRunningChange]);
  useEffect(() => {
    const list = timestamps.current;
    if (!list || current < 0) return;
    const row = list.children.item(current);
    if (!(row instanceof HTMLElement)) return;
    const parent = list.getBoundingClientRect(), bounds = row.getBoundingClientRect();
    if (bounds.top < parent.top || bounds.bottom > parent.bottom) {
      list.scrollTo({ top: list.scrollTop + bounds.top - parent.top - (list.clientHeight - bounds.height) / 2,
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  }, [current]);
  // A new timeline or voice restarts; Hindi lines filling in during live interpretation do not.
  useEffect(() => { stopRef.current(); buffers.current.clear(); }, [voice, voiceEngine, timeline]);
  useEffect(() => { setSrc(mediaSrc ?? null); }, [mediaSrc]);

  useEffect(() => {
    if (!videoId) return;
    let dead = false;
    let yt: YTPlayer | null = null;
    void loadYouTubeApi().then(() => {
      if (dead || !host.current || !window.YT) return;
      const el = document.createElement('div'); host.current.appendChild(el);
      yt = new window.YT.Player(el, { videoId, width: '100%', height: '100%', playerVars: { rel: 0, playsinline: 1, cc_load_policy: 0 }, events: {
        onReady: () => { if (!dead) { player.current = yt; setReady(true); } },
        onError: () => { if (!dead) { stopRef.current(); setError('यह video यहाँ नहीं चल सकती। ऊपर Hindi text पढ़ें या audio download करें।'); } },
      } });
    });
    return () => { dead = true; stopRef.current(); yt?.destroy(); player.current = null; setReady(false); };
  }, [videoId]);

  useEffect(() => {
    if (videoId || !src || !video.current) return;
    const el = video.current;
    const onReady = () => { player.current = htmlMediaDubPlayer(el); setReady(true); setError(''); };
    const onError = () => {
      if (mediaFallbackSrc && src !== mediaFallbackSrc) { setReady(false); setSrc(mediaFallbackSrc); return; }
      stopRef.current(); setReady(false);
      setError('यह video यहाँ नहीं चल पाई। Hindi text पढ़ें या नीचे से Hindi audio download करें।');
    };
    el.addEventListener('loadedmetadata', onReady); el.addEventListener('error', onError);
    if (el.readyState >= 1) onReady();
    return () => { el.removeEventListener('loadedmetadata', onReady); el.removeEventListener('error', onError); stopRef.current(); player.current = null; setReady(false); };
  }, [videoId, src, mediaFallbackSrc]);

  async function start(from = 0) {
    const p = player.current; if (!p || !segments[from]) return;
    stopRef.current();
    const id = ++generation.current, ctl = new AbortController();
    const originalRate = p.getPlaybackRate();
    const ctx = new AudioContext({ sampleRate: SPEECH_SAMPLE_RATE });
    intentPaused.current = false; setPaused(false); setRunning(true); setError('');
    let disposed = false;
    const finish = () => {
      if (disposed) return; disposed = true;
      ctl.abort(); void ctx.close().catch(() => {});
      if (generation.current !== id) return;
      generation.current++; p.setPlaybackRate(originalRate); p.pauseVideo(); p.unMute(); holding.current = false; setRunning(false); setCurrent(-1); setSpokenCount(0); setPaused(false);
      stopRef.current = () => {};
    };
    stopRef.current = () => { finish(); setStatus(''); };
    const pending = new Map<number, Promise<AudioBuffer>>();
    const waitForText = async (i: number) => {
      while (!latest.current[i]?.hindi.trim()) { ctl.signal.throwIfAborted(); await tick(); }
      return latest.current[i]?.hindi ?? '';
    };
    const getAudio = (i: number): Promise<AudioBuffer> => {
      const cached = buffers.current.get(i); if (cached) return Promise.resolve(cached);
      const existing = pending.get(i); if (existing) return existing;
      if (!segments[i]) return Promise.reject(new Error('Missing segment.'));
      // The previous part may hand its unfinished last words to this part, so its text is needed first.
      // Voice off: a silent part as long as the video part, so the text still follows the video with no speech request.
      if (!voiceOnRef.current) {
        const seg = segments[i];
        return waitForText(i).then(() => ctx.createBuffer(1, Math.max(1, Math.round(Math.max(0.1, seg.end - seg.start) * SPEECH_SAMPLE_RATE)), SPEECH_SAMPLE_RATE));
      }
      const promise = Promise.all([waitForText(i), i > 0 ? waitForText(i - 1) : Promise.resolve('')]).then(([text]) => {
        // Same Hindi line as the previous part (interpreter repeat): stay silent instead of speaking it twice.
        const previous = i > 0 ? latest.current[i - 1]?.hindi : undefined;
        if (i > 0 && isRepeatedLine(text, previous)) return ctx.createBuffer(1, 1, SPEECH_SAMPLE_RATE);
        // Repeated sentences are spoken once, and a part's unfinished last words move to the next part.
        const spoken = dubSpeechText(text, previous, i < latest.current.length - 1);
        if (!spoken) return ctx.createBuffer(1, 1, SPEECH_SAMPLE_RATE);
        return fetchDubAudio(spoken, voice, ctx, ctl.signal, voiceEngine);
      }).then(buffer => {
        if (generation.current === id) {
          buffers.current.set(i, buffer);
          // Bounded device memory: keep recent/look-ahead audio for replay, never an entire long lecture.
          while (buffers.current.size > 8) { const oldest = buffers.current.keys().next().value; if (oldest === undefined) break; buffers.current.delete(oldest); }
          setProvider(speechState.forceBackup || speechState.useBackup ? 'Lovable AI · Gemini 2.5 Pro TTS' : 'Sarvam · Bulbul v4-flash');
        }
        return buffer;
      });
      pending.set(i, promise);
      void promise.then(
        () => { if (pending.get(i) === promise) pending.delete(i); },
        () => { if (pending.get(i) === promise) pending.delete(i); },
      );
      return promise;
    };
    try {
      await runDubPlayback({ player: p, context: ctx, segments, from, signal: ctl.signal, getAudio,
        readyAudio: i => buffers.current.get(i),
        active: () => generation.current === id,
        paused: () => intentPaused.current, holding: value => { if (generation.current === id) holding.current = value; },
        update: (i, text) => { if (generation.current === id) { setCurrent(i); setSpokenCount(0); setStatus(i >= 0 && !latest.current[i]?.hindi.trim() ? 'यह हिस्सा अभी समझाया जा रहा है…' : text); } },
        progress: (i, fraction) => {
          if (generation.current !== id) return;
          const words = latest.current[i]?.hindi ?? '';
          setSpokenCount(spokenWordCount(words, fraction));
        },
      });
    } catch (e) {
      if (!ctl.signal.aborted && generation.current === id) setError(e instanceof Error ? e.message : 'Voice-over failed.');
    } finally { finish(); }
  }
  const startRef = useRef(start); startRef.current = start;
  const playFrom = useMemo(() => (i: number) => { void startRef.current(i); }, []);
  function togglePause() {
    intentPaused.current = !intentPaused.current; setPaused(intentPaused.current);
    if (intentPaused.current) player.current?.pauseVideo();
    else if (!holding.current) player.current?.playVideo();
  }
  function toggleVoice() {
    const next = !voiceOn;
    setVoiceOn(next); voiceOnRef.current = next; saveDubVoiceOn(next);
    // Restart from the current part so the change applies at once; already-made voice parts stay reusable.
    if (running) { const from = Math.max(0, currentRef.current); stopRef.current(); void startRef.current(from); }
  }
  const hasOriginal = !!original?.length && original.length === segments.length;
  return (
    <div data-soft-touch="off" className="overflow-hidden rounded-2xl border bg-card shadow-[0_24px_60px_-40px_color-mix(in_oklab,var(--foreground)_45%,transparent)]">
      {videoId
        ? <div className="aspect-video w-full bg-muted [&_iframe]:size-full" ref={host} />
        : src ? <video ref={video} src={src} controls playsInline preload="metadata" className="aspect-video w-full bg-foreground/90" />
        : null}
      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          {running ? <>
            <Button variant="secondary" className="touch-btn" onClick={togglePause} aria-label={paused ? 'Resume Hindi voice-over' : 'Pause Hindi voice-over'}>{paused ? <Play className="size-4" /> : <Pause className="size-4" />}{paused ? 'जारी रखें' : 'Pause'}</Button>
            <Button variant="outline" size="icon" className="touch-btn" aria-label="Stop Hindi voice-over" title="Stop" onClick={() => stopRef.current()}><Square className="size-4" /></Button>
          </> : <Button className="touch-btn" onClick={() => start(0)} disabled={!ready || !segments.length}>{ready ? <Play className="size-4" /> : <Loader2 className="size-4 animate-spin" />}{voiceOn ? 'Hindi voice-over चलाओ' : 'Video + Hindi text चलाओ'}</Button>}
          <Button type="button" variant={voiceOn ? 'outline' : 'secondary'} className="touch-btn" aria-pressed={!voiceOn} onClick={toggleVoice}
            aria-label={voiceOn ? 'Awaaz band karo' : 'Awaaz chalu karo'} title={voiceOn ? 'Awaaz band karo (voice credits bachao)' : 'Awaaz chalu karo'}>
            {voiceOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}{voiceOn ? 'Awaaz chalu' : 'Awaaz band'}
          </Button>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground" data-testid="dub-status" role="status">{paused ? 'Paused' : status}</span>
          <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-expanded={transcriptOpen} aria-controls={transcriptId}
            aria-label={transcriptOpen ? 'Transcript बंद करें' : 'Transcript खोलें'} title={transcriptOpen ? 'Transcript बंद करें' : 'Transcript खोलें'} onClick={() => setTranscriptOpen(value => !value)}>
            <ChevronDown className={`size-4 transition-transform motion-reduce:transition-none ${transcriptOpen ? 'rotate-180' : ''}`} />
          </Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><AudioLines className="size-4 text-primary" />{voiceOn ? provider : 'Awaaz band · sirf Hindi text (voice credit nahi lagta)'}</span>
          <span className="tabular-nums">{readyCount < segments.length ? `${readyCount}/${segments.length} हिस्से तैयार` : `${segments.length} हिस्से`} · {formatTime(segments.at(-1)?.end ?? 0)}</span>
          {hasOriginal && <span className="flex items-center gap-2"><Switch id="show-original" checked={showOriginal} onCheckedChange={setShowOriginal} /><Label htmlFor="show-original" className="text-xs font-normal">Original भी दिखाओ</Label></span>}
        </div>
        {error && <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
      </div>
      <ol id={transcriptId} hidden={!transcriptOpen} ref={timestamps} className="max-h-[26rem] divide-y overflow-y-auto border-t" aria-label="Timestamped Hindi voice-over">
        {segments.map((seg, i) => <TranscriptRow key={i} start={seg.start} hindi={seg.hindi} index={i} current={i === current} spoken={i === current ? spokenCount : 0}
          ready={ready} onPlay={playFrom} {...(showOriginal && hasOriginal ? { original: original?.[i] ?? '' } : {})} />)}
      </ol>
      {current >= 0 && segments[current]?.hindi && <p className="border-t border-l-4 border-l-primary bg-muted/60 px-4 py-3 text-sm leading-relaxed" data-testid="dub-caption"><SpokenCaption text={segments[current]?.hindi ?? ''} spoken={spokenCount} /></p>}
    </div>
  );
}
