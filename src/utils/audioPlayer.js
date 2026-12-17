// Hybrid Audio Engine: Local/Neural MP3 first -> Smart Arabic TTS fallback

const PAUSE_BETWEEN_REPEATS_MS = 900;
const PAUSE_BETWEEN_VERSES_MS = 700;

export function padVerseNum(num) {
  return String(num).padStart(3, "0");
}

export function getAudioUrl(num) {
  return `./audio/${padVerseNum(num)}.mp3`;
}

export function getArabicVoices() {
  if (typeof window === "undefined" || !window.speechSynthesis) return [];
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang && v.lang.toLowerCase().startsWith("ar"));
}

class HybridAudioPlayer {
  constructor() {
    this.sessionId = 0;
    this.audioEl = null;
    this.timerId = null;
  }

  stop() {
    this.sessionId += 1;
    if (this.timerId) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    if (this.audioEl) {
      try {
        this.audioEl.pause();
        this.audioEl.currentTime = 0;
        this.audioEl.src = "";
      } catch {
        // ignore cleanup error
      }
      this.audioEl = null;
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  }

  wait(ms, session) {
    return new Promise((resolve) => {
      this.timerId = setTimeout(() => {
        this.timerId = null;
        resolve(this.sessionId === session);
      }, ms);
    });
  }

  playMp3Once(verseNum, rate, session) {
    return new Promise((resolve, reject) => {
      if (this.sessionId !== session) return resolve(false);
      const audio = new Audio(getAudioUrl(verseNum));
      audio.playbackRate = rate;
      audio.preservesPitch = true;
      this.audioEl = audio;

      audio.onended = () => {
        if (this.audioEl === audio) this.audioEl = null;
        resolve(this.sessionId === session);
      };
      audio.onerror = () => {
        if (this.audioEl === audio) this.audioEl = null;
        reject(new Error("MP3 unavailable"));
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err) => {
          if (this.audioEl === audio) this.audioEl = null;
          reject(err);
        });
      }
    });
  }

  playTtsOnce(verse, rate, preferredVoiceName, session) {
    return new Promise((resolve, reject) => {
      if (this.sessionId !== session) return resolve(false);
      if (typeof window === "undefined" || !window.speechSynthesis) {
        return reject(new Error("Speech synthesis unsupported"));
      }

      const voices = getArabicVoices();
      const chosen =
        voices.find((v) => v.name === preferredVoiceName) ||
        voices.find((v) => v.lang.toLowerCase() === "ar-sa") ||
        voices[0] ||
        null;

      const u = new SpeechSynthesisUtterance(`${verse.sadr}، ${verse.ajuz}`);
      u.lang = chosen?.lang || "ar-SA";
      u.rate = rate;
      if (chosen) u.voice = chosen;

      u.onend = () => resolve(this.sessionId === session);
      u.onerror = () => reject(new Error("TTS playback failed"));

      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    });
  }

  async playSingleIteration(verse, { rate, preferredVoiceName, onSource }, session) {
    try {
      const ok = await this.playMp3Once(verse.num, rate, session);
      if (ok && onSource) onSource("mp3");
      return ok;
    } catch {
      if (this.sessionId !== session) return false;
      const arVoices = getArabicVoices();
      if (onSource) onSource(arVoices.length > 0 ? "tts" : "no-tts-voice");
      try {
        return await this.playTtsOnce(verse, rate, preferredVoiceName, session);
      } catch {
        return false;
      }
    }
  }

  async playVerse(verse, options = {}) {
    const {
      rate = 1,
      repeats = 1,
      preferredVoiceName = "",
      onSource,
      onRepeatTick,
      onFinish,
    } = options;

    this.stop();
    const session = this.sessionId;

    for (let rep = 1; rep <= repeats; rep++) {
      if (this.sessionId !== session) break;
      if (onRepeatTick) onRepeatTick(rep, repeats);

      const ok = await this.playSingleIteration(
        verse,
        { rate, preferredVoiceName, onSource },
        session
      );
      if (!ok || this.sessionId !== session) break;

      if (rep < repeats) {
        const stillActive = await this.wait(PAUSE_BETWEEN_REPEATS_MS, session);
        if (!stillActive) break;
      }
    }

    if (this.sessionId === session && onFinish) onFinish();
  }

  async playChapter(chapterVerses, startIdxInChapter, options = {}) {
    const {
      rate = 1,
      repeatsPerVerse = 1,
      loopChapter = false,
      preferredVoiceName = "",
      onVerseChange,
      onSource,
      onRepeatTick,
      onFinish,
    } = options;

    this.stop();
    const session = this.sessionId;
    let idx = Math.max(0, startIdxInChapter);

    while (this.sessionId === session) {
      for (; idx < chapterVerses.length; idx++) {
        if (this.sessionId !== session) break;
        const v = chapterVerses[idx];
        if (onVerseChange) onVerseChange(v);

        for (let rep = 1; rep <= repeatsPerVerse; rep++) {
          if (this.sessionId !== session) break;
          if (onRepeatTick) onRepeatTick(rep, repeatsPerVerse);

          const ok = await this.playSingleIteration(
            v,
            { rate, preferredVoiceName, onSource },
            session
          );
          if (!ok || this.sessionId !== session) {
            if (this.sessionId === session && onFinish) onFinish();
            return;
          }

          if (rep < repeatsPerVerse) {
            const stillActive = await this.wait(PAUSE_BETWEEN_REPEATS_MS, session);
            if (!stillActive) return;
          }
        }

        if (idx < chapterVerses.length - 1 || loopChapter) {
          const stillActive = await this.wait(PAUSE_BETWEEN_VERSES_MS, session);
          if (!stillActive) return;
        }
      }

      if (!loopChapter) break;
      idx = 0; // Restart chapter from verse 1 when Chapter Loop is active
    }

    if (this.sessionId === session && onFinish) onFinish();
  }
}

export const audioPlayer = new HybridAudioPlayer();