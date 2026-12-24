// Records a voice message. Nothing leaves the browser before the visitor presses Send.

const KINDS = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'];
export const LONGEST = 180;
export const canRecord = () => typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder === 'function';

export interface Recording {
  /** Ends it and gives back what was said. */
  stop(): Promise<{ data: Blob; secs: number; name: string }>;
  cancel(): void;
}

/** tick is told how long it has been, and how loud it is now, from 0 to 1. full is called when the time is up. */
export const startVoice = async (tick: (secs: number, loud: number) => void, full: () => void): Promise<Recording> => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const type = KINDS.find((k) => MediaRecorder.isTypeSupported(k));
  const rec = new MediaRecorder(stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 32_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  const began = performance.now();
  const secs = () => (performance.now() - began) / 1000;
  let context: AudioContext | undefined;
  let loud = () => 0;
  try {
    context = new AudioContext();
    const ear = context.createAnalyser();
    ear.fftSize = 512;
    context.createMediaStreamSource(stream).connect(ear);
    const wave = new Uint8Array(ear.fftSize);
    loud = () => {
      ear.getByteTimeDomainData(wave);
      return Math.min(1, Math.sqrt(wave.reduce((n, v) => n + ((v - 128) / 128) ** 2, 0) / wave.length) * 4);
    };
  } catch {
    // The recording works without the picture of it.
  }
  const timer = setInterval(() => {
    tick(secs(), loud());
    if (secs() >= LONGEST) full();
  }, 90);
  const end = () => {
    clearInterval(timer);
    void context?.close().catch(() => {});
    for (const t of stream.getTracks()) t.stop();
  };
  rec.start(1000);
  return {
    stop: () =>
      new Promise((ok) => {
        const long = Math.min(LONGEST, Math.max(1, Math.round(secs())));
        rec.onstop = () => {
          end();
          const kind = rec.mimeType.split(';')[0] || 'audio/webm';
          ok({ data: new Blob(parts, { type: kind }), secs: long, name: `voice.${kind.includes('mp4') ? 'm4a' : kind.includes('ogg') ? 'ogg' : 'webm'}` });
        };
        rec.stop();
      }),
    cancel() {
      rec.onstop = null;
      if (rec.state !== 'inactive') rec.stop();
      end();
    },
  };
};
export const clock = (secs: number) => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;
