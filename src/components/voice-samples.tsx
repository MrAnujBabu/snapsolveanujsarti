import { useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { Download, RotateCcw } from '@/components/attached-svg-icons';
import { Button } from '@/components/ui/button';

type VoiceSample = { id: string; name: string; url?: string };

const originals: VoiceSample[] = [
  { id: 'original-teacher', name: 'Indian teacher' },
  { id: 'original-polished', name: 'Indian teacher · polished' },
  { id: 'original-scene', name: 'Mithali · scene' },
];
const alternatives: VoiceSample[] = [
  { id: 'kore', name: 'Kore' },
  { id: 'aoede', name: 'Aoede' },
  { id: 'leda', name: 'Leda' },
];

/** Saved recordings only; never assigns a sample's identity to the live tutor. */
export function VoiceSamples({ disabled = false, sampleId }: { disabled?: boolean; sampleId?: string }) {
  const [group, setGroup] = useState<'original' | 'alternative'>(sampleId ? 'alternative' : 'original');
  const [playing, setPlaying] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const audio = useRef<HTMLAudioElement>(null);
  const revision = useRef(0);
  const stop = () => {
    revision.current += 1;
    if (audio.current && !audio.current.paused) audio.current.pause();
    setPlaying(null); setPaused(false); setLoading(false); setElapsed(0); setDuration(0);
  };
  useEffect(() => { if (disabled) stop(); }, [disabled]);
  useEffect(() => () => { revision.current += 1; if (audio.current && !audio.current.paused) audio.current.pause(); }, []);
  const play = async (sample: (typeof originals)[number], replay = false) => {
    if (disabled) return;
    if (!sample.url) {
      setError('Audio sample file was not included in this ZIP. Re-upload it to restore playback.');
      return;
    }
    const player = audio.current;
    if (!player) return;
    if (playing === sample.id && !paused && !replay) {
      revision.current += 1;
      player.pause(); setPaused(true); setLoading(false);
      return;
    }
    const same = playing === sample.id;
    if (!same) {
      stop(); player.src = sample.url;
    }
    if (replay || !same || player.ended) { player.currentTime = 0; setElapsed(0); }
    setError(''); setPaused(false);
    const current = revision.current;
    setPlaying(sample.id); setLoading(true);
    try {
      await player.play();
      if (revision.current === current) setLoading(false);
    } catch {
      if (revision.current === current) { stop(); setError('Sample nahi chala. Dobara Play dabao.'); }
    }
  };
  return <section className="space-y-3 text-left" aria-label="Voice samples">
    <h2 className="text-sm font-semibold">Voice samples</h2>
    {!sampleId && <div className="flex gap-1 border-b pb-2">
      <Button size="sm" variant={group === 'original' ? 'secondary' : 'ghost'} aria-pressed={group === 'original'} onClick={() => { stop(); setGroup('original'); }}>Uploaded originals</Button>
      <Button size="sm" variant={group === 'alternative' ? 'secondary' : 'ghost'} aria-pressed={group === 'alternative'} onClick={() => { stop(); setGroup('alternative'); }}>AI alternatives</Button>
    </div>}
    <p role="status" className="text-xs text-muted-foreground">Six sample recordings were referenced by old links but were not included in the ZIP. Playback and downloads return after those files are re-uploaded.</p>
    <p className="text-xs text-muted-foreground">{group === 'original' ? 'Original recordings · live tutor clone available nahi hai.' : 'Gemini Hindi/Hinglish samples · live-call awaaz se alag, exact clone nahi.'}</p>
    <div className="divide-y divide-border">
      {(group === 'original' ? originals : alternatives).filter(sample => !sampleId || sample.id === sampleId).map(sample => <div key={sample.id} className="flex min-h-12 items-center gap-2 py-1">
        <span className="min-w-0 flex-1 break-words text-sm">{sample.name}</span>
        <Button size="icon" variant="outline" className="size-10 shrink-0" disabled={disabled || !sample.url} aria-label={`${playing === sample.id && !paused ? 'Pause' : 'Play'} ${sample.name} sample`} title={`${playing === sample.id && !paused ? 'Pause' : 'Play'} ${sample.name}`} onClick={() => void play(sample)}>{playing === sample.id && !paused ? <Pause className="size-4" /> : <Play className="size-4" />}</Button>
        <Button size="icon" variant="ghost" className="size-10 shrink-0" disabled={disabled || !sample.url} aria-label={`Replay ${sample.name} sample`} title={`Replay ${sample.name}`} onClick={() => void play(sample, true)}><RotateCcw className="size-4" /></Button>
        {sample.url ? <Button size="icon" variant="ghost" className="size-10 shrink-0" asChild><a href={sample.url} download={`${sample.id}.wav`} aria-label={`Download ${sample.name} sample`} title={`Download ${sample.name}`}><Download className="size-4" /></a></Button> : <Button size="icon" variant="ghost" className="size-10 shrink-0" disabled aria-label={`Download ${sample.name} sample`} title={`Download ${sample.name}`}><Download className="size-4" /></Button>}
      </div>)}
    </div>
    {playing && <p role="status" className="text-xs tabular-nums text-muted-foreground">{paused ? 'Paused' : 'Playing'} · {Math.floor(elapsed)} / {Math.floor(duration)} s</p>}
    {loading && <p role="status" className="text-xs text-muted-foreground">Sample load ho raha hai…</p>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <audio ref={audio} aria-label="Sample audio" preload="none" onTimeUpdate={e => setElapsed(e.currentTarget.currentTime)} onLoadedMetadata={e => setDuration(e.currentTarget.duration)} onEnded={() => { setPaused(true); setLoading(false); }} onError={() => { stop(); setError('Sample audio load nahi hua.'); }} />
  </section>;
}