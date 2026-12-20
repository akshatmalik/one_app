import { useEffect, useRef, useState } from 'react';

export function useRewindSound() {
  const [enabled, setEnabled] = useState(false);
  const audio = useRef<AudioContext>();
  useEffect(() => () => { void audio.current?.close(); }, []);

  function tune(notes: number[]) {
    const context = audio.current;
    if (!context) return;
    notes.forEach((frequency,i) => {
      const start = context.currentTime + i*0.095;
      const osc = context.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = frequency;
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.001,start);
      gain.gain.linearRampToValueAtTime(0.14,start+0.012);
      gain.gain.exponentialRampToValueAtTime(0.001,start+0.35);
      osc.connect(gain).connect(context.destination);
      osc.start(start);
      osc.stop(start+0.36);
    });
  }
  function toggle() {
    if (!enabled) {
      audio.current ??= new AudioContext();
      void audio.current.resume();
      tune([392,523,784]);
    }
    setEnabled(!enabled);
  }
  return {enabled, toggle, win: (final: boolean) => {
    if (enabled) tune(final ? [392,523,659,784,1047,784,1047,1319,1568] : [523,659,784,1047]);
  }};
}
