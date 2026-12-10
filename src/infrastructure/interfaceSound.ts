let context: AudioContext | undefined;
let lastCue = -Infinity;

export function prepareInterfaceSound() {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended")
      void context.resume().catch(() => undefined);
  } catch {
    // Audio support is optional for every workflow.
  }
}

export async function playInterfaceSound() {
  try {
    prepareInterfaceSound();
    const audio = context;
    if (!audio) return;
    if (audio.state === "suspended") await audio.resume();
    if (audio.state !== "running" || performance.now() - lastCue < 300) return;
    lastCue = performance.now();
    [659, 880].forEach((frequency, index) => {
      const start = audio.currentTime + 0.015 + index * 0.055;
      const oscillator = audio.createOscillator();
      const volume = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      volume.gain.setValueAtTime(0.001, start);
      volume.gain.exponentialRampToValueAtTime(0.07, start + 0.012);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.105);
      oscillator.connect(volume).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.11);
      oscillator.onended = () => {
        oscillator.disconnect();
        volume.disconnect();
      };
    });
  } catch {
    // A blocked or unavailable audio device leaves the visual confirmation intact.
  }
}
