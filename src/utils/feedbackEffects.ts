export type FeedbackOutcome = 'correct' | 'wrong' | 'podium';
export type EdgeFlashKind = 'correct' | 'wrong';

const SOUND_STORAGE_KEY = 'cadeia_logistica_sound';
const THEME_STORAGE_KEY = 'cadeia_logistica_theme';
const FLASH_EVENT_NAME = 'cadeia:edge-flash';

let sharedAudioCtx: AudioContext | null = null;

export function getInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

export function applyTheme(theme: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (saved === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return true;
}

export function saveSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

export function playFeedbackSound(outcome: FeedbackOutcome): void {
  if (typeof window === 'undefined' || !isSoundEnabled()) return;

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }

    const notes =
      outcome === 'correct'
        ? [
            { f: 523.25, d: 0.09, g: 0.18, type: 'sine' as OscillatorType },
            { f: 659.25, d: 0.09, g: 0.2, type: 'sine' as OscillatorType },
            { f: 783.99, d: 0.16, g: 0.22, type: 'sine' as OscillatorType },
          ]
        : outcome === 'podium'
          ? [
              { f: 523.25, d: 0.1, g: 0.18, type: 'sine' as OscillatorType },
              { f: 659.25, d: 0.1, g: 0.2, type: 'sine' as OscillatorType },
              { f: 783.99, d: 0.1, g: 0.22, type: 'sine' as OscillatorType },
              { f: 1046.5, d: 0.26, g: 0.24, type: 'sine' as OscillatorType },
            ]
          : [
              { f: 349.23, d: 0.14, g: 0.22, type: 'triangle' as OscillatorType },
              { f: 246.94, d: 0.24, g: 0.24, type: 'triangle' as OscillatorType },
            ];

    let start = sharedAudioCtx.currentTime;
    for (const note of notes) {
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.f, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(note.g, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + note.d);

      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(start);
      osc.stop(start + note.d);
      start += note.d * 0.9;
    }
  } catch {
    // Ignore audio context restrictions gracefully
  }
}

export function triggerEdgeFlash(kind: EdgeFlashKind): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<EdgeFlashKind>(FLASH_EVENT_NAME, { detail: kind }));
}

export function triggerAnswerFeedback(isCorrect: boolean): void {
  playFeedbackSound(isCorrect ? 'correct' : 'wrong');
  triggerEdgeFlash(isCorrect ? 'correct' : 'wrong');
}

export function subscribeEdgeFlash(handler: (kind: EdgeFlashKind) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const listener = (event: Event) => {
    const customEvent = event as CustomEvent<EdgeFlashKind>;
    if (customEvent.detail === 'correct' || customEvent.detail === 'wrong') {
      handler(customEvent.detail);
    }
  };
  window.addEventListener(FLASH_EVENT_NAME, listener);
  return () => window.removeEventListener(FLASH_EVENT_NAME, listener);
}
