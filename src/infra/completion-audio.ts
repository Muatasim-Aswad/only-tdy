let audio: AudioContext | undefined;

/** Call from the user gesture, then play only after the task save succeeds. */
export function prepareCompletionAudio(): (() => void) | undefined {
  if (typeof AudioContext !== 'function') return undefined;
  try {
    const context =
      audio === undefined || audio.state === 'closed'
        ? (audio = new AudioContext())
        : audio;
    if (context.state !== 'running') {
      void context.resume().catch(() => undefined);
    }

    return () => {
      if (context.state !== 'running' || document.visibilityState !== 'visible')
        return;
      try {
        playTick(context);
      } catch {
        // Audio feedback must never turn a completed task into a save error.
      }
    };
  } catch {
    return undefined;
  }
}

function playTick(context: AudioContext): void {
  const start = context.currentTime;
  const end = start + 0.075;
  const tone = context.createOscillator();
  const volume = context.createGain();
  tone.frequency.setValueAtTime(810, start);
  tone.frequency.exponentialRampToValueAtTime(510, end);
  volume.gain.setValueAtTime(0, start);
  volume.gain.linearRampToValueAtTime(0.095, start + 0.004);
  volume.gain.exponentialRampToValueAtTime(0.0001, end);
  tone.connect(volume);
  volume.connect(context.destination);
  tone.addEventListener(
    'ended',
    () => {
      tone.disconnect();
      volume.disconnect();
    },
    { once: true },
  );
  tone.start(start);
  tone.stop(end);
}
