export const ARABIC_FONT =
  "'Amiri', 'Traditional Arabic', 'Scheherazade New', 'Noto Naskh Arabic', serif";

export const THEMES = {
  parchment: {
    id: "parchment",
    name: "Classic Parchment",
    swatch: "#A9791F",
    bg: "#FBF7EC",
    sidebarBg: "#F5EEDB",
    surface: "#FFFFFF",
    surfaceAlt: "#F3ECDA",
    border: "#DECFA8",
    ink: "#16113D",
    text: "#1F1B33",
    muted: "#4F4838",
    accent: "#926512",
    accentSoft: "#F3E4BE",
    success: "#0B5D48",
    successSoft: "#DDF2EA",
    danger: "#991B1B",
    dangerSoft: "#FEE2E2",
    isDark: false,
  },
  midnight: {
    id: "midnight",
    name: "Midnight Study",
    swatch: "#1E293B",
    bg: "#0B1020",
    sidebarBg: "#11182D",
    surface: "#16203A",
    surfaceAlt: "#1E2B4B",
    border: "#304166",
    ink: "#F8FAFC",
    text: "#E2E8F0",
    muted: "#94A3B8",
    accent: "#E5B452",
    accentSoft: "#2C2617",
    success: "#34D399",
    successSoft: "#0E342A",
    danger: "#F87171",
    dangerSoft: "#3B181E",
    isDark: true,
  },
  emerald: {
    id: "emerald",
    name: "Emerald Madrasa",
    swatch: "#0F6E56",
    bg: "#EFF6F2",
    sidebarBg: "#E2EFE8",
    surface: "#FFFFFF",
    surfaceAlt: "#E4F1EA",
    border: "#B2D2C3",
    ink: "#093026",
    text: "#132A23",
    muted: "#34594E",
    accent: "#0D6A51",
    accentSoft: "#D1ECE1",
    success: "#0B5D48",
    successSoft: "#CBEAD9",
    danger: "#991B1B",
    dangerSoft: "#FEE2E2",
    isDark: false,
  },
  crisp: {
    id: "crisp",
    name: "Crisp Daylight",
    swatch: "#1D4ED8",
    bg: "#FFFFFF",
    sidebarBg: "#F1F5F9",
    surface: "#FFFFFF",
    surfaceAlt: "#E2E8F0",
    border: "#94A3B8",
    ink: "#030712",
    text: "#0F172A",
    muted: "#334155",
    accent: "#1D4ED8",
    accentSoft: "#DBEAFE",
    success: "#047857",
    successSoft: "#D1FAE5",
    danger: "#B91C1C",
    dangerSoft: "#FEE2E2",
    isDark: false,
  },
};

export const CERT_PALETTES = {
  gold: {
    id: "gold",
    name: "Royal Parchment",
    bg: "#FBF7EC",
    outer: "#926512",
    inner: "#DECFA8",
    ink: "#16113D",
    body: "#231E3A",
    accent: "#926512",
    badgeBg: "#F3E4BE",
  },
  emerald: {
    id: "emerald",
    name: "Emerald Ijazah",
    bg: "#F3F9F6",
    outer: "#0D6A51",
    inner: "#9FD1BE",
    ink: "#083026",
    body: "#15322A",
    accent: "#0D6A51",
    badgeBg: "#D4EFE4",
  },
  indigo: {
    id: "indigo",
    name: "Classic Indigo",
    bg: "#FFFFFF",
    outer: "#1E3A8A",
    inner: "#93C5FD",
    ink: "#0F172A",
    body: "#1E293B",
    accent: "#1D4ED8",
    badgeBg: "#DBEAFE",
  },
  obsidian: {
    id: "obsidian",
    name: "Obsidian Gold",
    bg: "#111827",
    outer: "#E5B452",
    inner: "#4B5563",
    ink: "#F9FAFB",
    body: "#E5E7EB",
    accent: "#E5B452",
    badgeBg: "#2A2414",
  },
};

export function stripTashkeel(str = "") {
  return str
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .trim();
}

export function safeLoad(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function safeSave(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota errors gracefully
  }
}

export function seededShuffle(arr, seed) {
  const copy = [...arr];
  let s = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 9301 + 49297) % 233280;
    const j = Math.floor((s / 233280) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function buildCloze(verse, allVerses, mode = "word") {
  if (mode === "ajuz") {
    const others = allVerses
      .filter((v) => v.num !== verse.num && stripTashkeel(v.ajuz) !== stripTashkeel(verse.ajuz))
      .map((v) => v.ajuz);
    const distractors = seededShuffle(others, verse.num * 41 + 7).slice(0, 3);
    return {
      mode: "ajuz",
      promptSadr: verse.sadr,
      correct: verse.ajuz,
      options: seededShuffle([verse.ajuz, ...distractors], verse.num * 17 + 3),
    };
  }

  const words = verse.arabic.split(/\s+/).filter(Boolean);
  const candidates = words
    .map((w, idx) => ({ w, idx }))
    .filter((o) => stripTashkeel(o.w).length >= 3);
  const target =
    candidates[Math.floor(candidates.length * 0.55)] || candidates[0] || { w: words[0], idx: 0 };
  const targetNorm = stripTashkeel(target.w);

  // Pull nearby verses for realistic distractors while keeping performance fast on 380 verses
  const start = Math.max(0, verse.num - 25);
  const end = Math.min(allVerses.length, verse.num + 25);
  const poolSet = new Map();
  for (let k = start; k < end; k++) {
    const vWords = allVerses[k].arabic.split(/\s+/);
    for (const w of vWords) {
      const norm = stripTashkeel(w);
      if (norm.length >= 3 && norm !== targetNorm && !poolSet.has(norm)) {
        poolSet.set(norm, w);
      }
    }
  }

  const distractors = seededShuffle(Array.from(poolSet.values()), verse.num * 37 + 11).slice(0, 3);
  return {
    mode: "word",
    words,
    blankIdx: target.idx,
    correct: target.w,
    options: seededShuffle([target.w, ...distractors], verse.num * 13 + 5),
  };
}

export function sm2Update(prev, quality) {
  // quality: 1 Again, 3 Hard, 4 Good, 5 Easy
  const efPrev = prev?.ef ?? 2.5;
  const repsPrev = prev?.reps ?? 0;
  const intervalPrev = prev?.interval ?? 0;

  let reps = repsPrev;
  let interval = 1;
  if (quality < 3) {
    reps = 0;
    interval = 1;
  } else {
    reps = repsPrev + 1;
    if (reps === 1) interval = quality === 5 ? 3 : 1;
    else if (reps === 2) interval = quality === 3 ? 3 : 6;
    else interval = Math.round(intervalPrev * (quality === 3 ? 1.2 : efPrev));
  }

  const ef = Math.max(1.3, efPrev + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
  const dueDate = new Date(Date.now() + interval * 86400000).toISOString().slice(0, 10);
  return { reps, interval, ef: Number(ef.toFixed(2)), dueDate };
}

export function isDueToday(srEntry) {
  if (!srEntry || !srEntry.dueDate) return false;
  const today = new Date().toISOString().slice(0, 10);
  return srEntry.dueDate <= today;
}

export function getRank(masteredCount, totalVerses) {
  const pct = totalVerses ? (masteredCount / totalVerses) * 100 : 0;
  if (masteredCount >= totalVerses && totalVerses > 0) return "Hafiz of al-Mulhah";
  if (pct >= 75) return "Senior Nahw Scholar";
  if (pct >= 50) return "Intermediate Grammarian";
  if (pct >= 25) return "Dedicated Mutqin";
  if (pct >= 5) return "Rising Student of Nahw";
  return "Seeker of Arabic Grammar";
}