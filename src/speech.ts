export function speak(text: string, rate = 1): Promise<"ok" | "unavailable"> {
  if (!text || typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve("unavailable");
  }
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = rate;
    const voices = window.speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().startsWith("en"));
    if (voices[0]) utterance.voice = voices[0];
    let settled = false;
    const finish = (value: "ok" | "unavailable") => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    utterance.onend = () => finish("ok");
    utterance.onerror = () => finish("unavailable");
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    window.setTimeout(() => finish("ok"), 5000);
  });
}

export function stopSpeech() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
