import { useCallback, useEffect, useRef, useState } from 'react';

// Feedback for the staff scanner: a full-screen overlay plus audible + haptic
// confirmation. iOS Safari ignores navigator.vibrate, so a WebAudio beep is the
// primary signal; vibration is additive where supported.

const SUCCESS_AUTO_DISMISS_MS = 1500;

const TONES = {
  success: [{ freq: 880, duration: 0.12 }, { freq: 1320, duration: 0.14 }],
  warning: [{ freq: 520, duration: 0.18 }],
  danger: [{ freq: 220, duration: 0.14 }, { freq: 180, duration: 0.2 }],
};

export function useScannerFeedback() {
  const [overlayState, setOverlayState] = useState(null);
  const audioRef = useRef(null);
  const dismissTimerRef = useRef(null);

  // Must be called from a user gesture (e.g. "activar cámara") so iOS unlocks audio.
  const primeAudio = useCallback(() => {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioRef.current) audioRef.current = new Ctx();
      if (audioRef.current.state === 'suspended') audioRef.current.resume().catch(() => {});
    } catch {
      // Audio is best-effort.
    }
  }, []);

  const playTone = useCallback((type) => {
    const ctx = audioRef.current;
    if (!ctx) return;
    const steps = TONES[type] || TONES.warning;
    let startAt = ctx.currentTime;
    for (const step of steps) {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = step.freq;
        gain.gain.setValueAtTime(0.0001, startAt);
        gain.gain.exponentialRampToValueAtTime(0.25, startAt + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, startAt + step.duration);
        osc.connect(gain).connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + step.duration);
        startAt += step.duration;
      } catch {
        // ignore individual tone failures
      }
    }
  }, []);

  const showOverlay = useCallback(({ type, title, message, participantName = null, meta = null }) => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }

    setOverlayState({ type, title, message, participantName, meta });

    playTone(type);
    if (navigator.vibrate) {
      if (type === 'success') navigator.vibrate(200);
      else if (type === 'warning') navigator.vibrate([60, 60, 60]);
      else navigator.vibrate([80, 60, 80, 60, 120]);
    }

    // Success clears itself so the operator can keep scanning hands-free.
    if (type === 'success') {
      dismissTimerRef.current = setTimeout(() => setOverlayState(null), SUCCESS_AUTO_DISMISS_MS);
    }
  }, [playTone]);

  const clearOverlay = useCallback(() => {
    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current);
      dismissTimerRef.current = null;
    }
    setOverlayState(null);
  }, []);

  useEffect(() => () => {
    if (dismissTimerRef.current) clearTimeout(dismissTimerRef.current);
  }, []);

  return { overlayState, showOverlay, clearOverlay, primeAudio };
}
