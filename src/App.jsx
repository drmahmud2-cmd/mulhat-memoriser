import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  Bookmark,
  BookOpen,
  Brain,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  HelpCircle,
  Lock,
  Menu,
  Palette,
  Play,
  Repeat,
  RotateCw,
  Search,
  Sparkles,
  Square,
  Unlock,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import mulhatData from "./data/mulhat_380.json";
import {
  ARABIC_FONT,
  THEMES,
  buildCloze,
  isDueToday,
  safeLoad,
  safeSave,
  sm2Update,
  stripTashkeel,
} from "./themes";
import { audioPlayer, getArabicVoices } from "./utils/audioPlayer";
import {
  FREE_VERSE_LIMIT,
  PRICE_NGN,
  isFullEditionUnlocked,
  isVerseLocked,
} from "./utils/license";
import HifzSidebar from "./components/HifzSidebar";
import CertificateModal from "./components/CertificateModal";
import LicenseModal from "./components/LicenseModal";

const CHAPTERS = mulhatData.chapters || [];
const VERSES = mulhatData.verses || [];

export default function App() {
  const [unlocked, setUnlocked] = useState(() => isFullEditionUnlocked());
  const [licenseOpen, setLicenseOpen] = useState(false);

  const [themeId, setThemeId] = useState(() => safeLoad("mulhat_theme", "parchment"));
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [certOpen, setCertOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const [currentIndex, setCurrentIndex] = useState(() => {
    const saved = Math.min(safeLoad("mulhat_idx", 0), Math.max(0, VERSES.length - 1));
    if (!isFullEditionUnlocked() && VERSES[saved] && isVerseLocked(VERSES[saved].num)) {
      return 0;
    }
    return saved;
  });
  const [selectedChapterId, setSelectedChapterId] = useState(
    () => VERSES[currentIndex]?.chapterId || CHAPTERS[0]?.id || "prologue"
  );
  const [mode, setMode] = useState("study"); // study | cloze | recall | teaser
  const [clozeType, setClozeType] = useState("word"); // word | ajuz
  const [showTashkeel, setShowTashkeel] = useState(() => safeLoad("mulhat_tashkeel", true));
  const [fontSize, setFontSize] = useState(() => safeLoad("mulhat_font", "L")); // M | L | XL
  const [showGuide, setShowGuide] = useState(false);

  // Persisted progress
  const [statusMap, setStatusMap] = useState(() => safeLoad("mulhat_status", {}));
  const [srMap, setSrMap] = useState(() => safeLoad("mulhat_sr", {}));
  const [bookmarks, setBookmarks] = useState(() => safeLoad("mulhat_bookmarks", {}));
  const [notes, setNotes] = useState(() => safeLoad("mulhat_notes", {}));
  const [solvedTeasers, setSolvedTeasers] = useState(() => safeLoad("mulhat_teasers", {}));
  const [xp, setXp] = useState(() => safeLoad("mulhat_xp", 0));
  const [dailyGoal, setDailyGoal] = useState(() => safeLoad("mulhat_goal", 10));
  const [activityLog, setActivityLog] = useState(() => safeLoad("mulhat_activity", {}));

  // Mode-local states
  const [clozePick, setClozePick] = useState(null);
  const [recallRevealed, setRecallRevealed] = useState(false);
  const [teaserRevealed, setTeaserRevealed] = useState(false);

  // Hybrid Audio states
  const [speechRate, setSpeechRate] = useState(() => safeLoad("mulhat_rate", 1));
  const [loopCount, setLoopCount] = useState(() => safeLoad("mulhat_loop", 1));
  const [loopChapter, setLoopChapter] = useState(false);
  const [preferredVoice, setPreferredVoice] = useState(() => safeLoad("mulhat_tts_voice", ""));
  const [arabicVoices, setArabicVoices] = useState([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [chapterPlaying, setChapterPlaying] = useState(false);
  const [audioSource, setAudioSource] = useState(""); // "mp3" | "tts" | "no-tts-voice"
  const [repeatStatus, setRepeatStatus] = useState("");

  const touchStartXRef = useRef(null);

  const t = THEMES[themeId] || THEMES.parchment;
  const verse = VERSES[currentIndex] || VERSES[0];
  const chapter = useMemo(
    () => CHAPTERS.find((c) => c.id === verse?.chapterId) || CHAPTERS[0],
    [verse]
  );

  useEffect(() => safeSave("mulhat_theme", themeId), [themeId]);
  useEffect(() => safeSave("mulhat_idx", currentIndex), [currentIndex]);
  useEffect(() => safeSave("mulhat_tashkeel", showTashkeel), [showTashkeel]);
  useEffect(() => safeSave("mulhat_font", fontSize), [fontSize]);
  useEffect(() => safeSave("mulhat_status", statusMap), [statusMap]);
  useEffect(() => safeSave("mulhat_sr", srMap), [srMap]);
  useEffect(() => safeSave("mulhat_bookmarks", bookmarks), [bookmarks]);
  useEffect(() => safeSave("mulhat_notes", notes), [notes]);
  useEffect(() => safeSave("mulhat_teasers", solvedTeasers), [solvedTeasers]);
  useEffect(() => safeSave("mulhat_xp", xp), [xp]);
  useEffect(() => safeSave("mulhat_goal", dailyGoal), [dailyGoal]);
  useEffect(() => safeSave("mulhat_activity", activityLog), [activityLog]);
  useEffect(() => safeSave("mulhat_rate", speechRate), [speechRate]);
  useEffect(() => safeSave("mulhat_loop", loopCount), [loopCount]);
  useEffect(() => safeSave("mulhat_tts_voice", preferredVoice), [preferredVoice]);

  // Load device Arabic TTS voices asynchronously (for fallback mode)
  useEffect(() => {
    const syncVoices = () => setArabicVoices(getArabicVoices());
    syncVoices();
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.addEventListener?.("voiceschanged", syncVoices);
      return () => window.speechSynthesis.removeEventListener?.("voiceschanged", syncVoices);
    }
  }, []);

  useEffect(() => {
    if (verse?.chapterId) setSelectedChapterId(verse.chapterId);
    setClozePick(null);
    setRecallRevealed(false);
    setTeaserRevealed(false);
  }, [currentIndex, verse?.chapterId]);

  const stopAudio = () => {
    audioPlayer.stop();
    setIsPlaying(false);
    setChapterPlaying(false);
    setRepeatStatus("");
  };

  useEffect(() => () => audioPlayer.stop(), []);

  const handleReciteVerse = () => {
    if (!verse) return;
    if (!unlocked && isVerseLocked(verse.num)) {
      setLicenseOpen(true);
      return;
    }
    if (isPlaying && !chapterPlaying) {
      stopAudio();
      return;
    }
    setChapterPlaying(false);
    setIsPlaying(true);
    audioPlayer.playVerse(verse, {
      rate: speechRate,
      repeats: loopCount,
      preferredVoiceName: preferredVoice,
      onSource: (src) => setAudioSource(src),
      onRepeatTick: (rep, total) => setRepeatStatus(total > 1 ? `${rep}/${total}` : ""),
      onFinish: () => {
        setIsPlaying(false);
        setRepeatStatus("");
      },
    });
  };

  const handlePlayChapter = () => {
    if (!verse) return;
    if (!unlocked && isVerseLocked(verse.num)) {
      setLicenseOpen(true);
      return;
    }
    if (chapterPlaying) {
      stopAudio();
      return;
    }
    const chapVerses = VERSES.filter(
      (v) => v.chapterId === verse.chapterId && (unlocked || !isVerseLocked(v.num))
    );
    if (chapVerses.length === 0) {
      setLicenseOpen(true);
      return;
    }
    const startPos = Math.max(0, chapVerses.findIndex((v) => v.num === verse.num));

    setChapterPlaying(true);
    setIsPlaying(true);
    audioPlayer.playChapter(chapVerses, startPos, {
      rate: speechRate,
      repeatsPerVerse: loopCount,
      loopChapter,
      preferredVoiceName: preferredVoice,
      onVerseChange: (v) => {
        const globalIdx = VERSES.findIndex((x) => x.num === v.num);
        if (globalIdx !== -1) setCurrentIndex(globalIdx);
      },
      onSource: (src) => setAudioSource(src),
      onRepeatTick: (rep, total) => setRepeatStatus(total > 1 ? `${rep}/${total}` : ""),
      onFinish: () => {
        setIsPlaying(false);
        setChapterPlaying(false);
        setRepeatStatus("");
      },
    });
  };

  const recordTodayActivity = (points = 10) => {
    const today = new Date().toISOString().slice(0, 10);
    setActivityLog((prev) => ({ ...prev, [today]: (prev[today] || 0) + 1 }));
    setXp((x) => x + points);
  };

  const markStatus = (num, nextStatus, points = 10) => {
    setStatusMap((prev) => ({ ...prev, [num]: nextStatus }));
    recordTodayActivity(points);
  };

  const goTo = (i) => {
    const clamped = Math.max(0, Math.min(VERSES.length - 1, i));
    const target = VERSES[clamped];
    if (!unlocked && target && isVerseLocked(target.num)) {
      stopAudio();
      setLicenseOpen(true);
      return;
    }
    stopAudio();
    setCurrentIndex(clamped);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (certOpen || toolsOpen || searchOpen || licenseOpen) return;
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.key === "ArrowRight") goTo(currentIndex + 1);
      if (e.key === "ArrowLeft") goTo(currentIndex - 1);
      if (e.key === " " && mode === "recall") {
        e.preventDefault();
        setRecallRevealed((r) => !r);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [currentIndex, mode, certOpen, toolsOpen, searchOpen, licenseOpen, unlocked]);

  const cloze = useMemo(
    () => (verse ? buildCloze(verse, VERSES, clozeType) : null),
    [verse?.num, clozeType]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim();
    if (!q) return [];
    const qNorm = stripTashkeel(q).toLowerCase();
    return VERSES.filter((v) => {
      if (String(v.num) === q) return true;
      if (stripTashkeel(v.arabic).includes(qNorm)) return true;
      if (v.translation.toLowerCase().includes(qNorm)) return true;
      if (v.chapter.toLowerCase().includes(qNorm)) return true;
      return false;
    }).slice(0, 30);
  }, [searchQuery]);

  const masteredCount = useMemo(
    () => Object.values(statusMap).filter((s) => s === "mastered").length,
    [statusMap]
  );

  const completedChaptersCount = useMemo(() => {
    let count = 0;
    for (const ch of CHAPTERS) {
      const chVerses = VERSES.filter((v) => v.chapterId === ch.id);
      if (chVerses.length > 0 && chVerses.every((v) => statusMap[v.num] === "mastered")) {
        count += 1;
      }
    }
    return count;
  }, [statusMap]);

  const dueVerses = useMemo(
    () => VERSES.filter((v) => isDueToday(srMap[v.num])),
    [srMap]
  );

  const todayKey = new Date().toISOString().slice(0, 10);
  const todayCount = activityLog[todayKey] || 0;
  const streak = useMemo(() => {
    let s = 0;
    const d = new Date();
    while (true) {
      const k = d.toISOString().slice(0, 10);
      if (activityLog[k]) {
        s += 1;
        d.setDate(d.getDate() - 1);
      } else break;
    }
    return s;
  }, [activityLog]);

  const formatAr = (str) => (showTashkeel ? str : stripTashkeel(str));
  const arSize = fontSize === "M" ? "1.35rem" : fontSize === "XL" ? "2.05rem" : "1.7rem";

  const exportBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      statusMap,
      srMap,
      bookmarks,
      notes,
      solvedTeasers,
      xp,
      dailyGoal,
      activityLog,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mulhat-hifz-backup-${todayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const importBackup = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (data.statusMap) setStatusMap(data.statusMap);
        if (data.srMap) setSrMap(data.srMap);
        if (data.bookmarks) setBookmarks(data.bookmarks);
        if (data.notes) setNotes(data.notes);
        if (data.solvedTeasers) setSolvedTeasers(data.solvedTeasers);
        if (typeof data.xp === "number") setXp(data.xp);
        if (typeof data.dailyGoal === "number") setDailyGoal(data.dailyGoal);
        if (data.activityLog) setActivityLog(data.activityLog);
        alert("Backup restored successfully.");
      } catch {
        alert("Invalid backup JSON file.");
      }
    };
    reader.readAsText(file);
  };

  if (!verse) {
    return (
      <div className="p-8 text-center font-semibold">
        Run <code>python extract_mulhat.py</code> first to generate <code>src/data/mulhat_380.json</code>.
      </div>
    );
  }

  return (
    <div
      className="min-h-screen flex flex-col lg:flex-row"
      style={{ background: t.bg, color: t.text }}
      onTouchStart={(e) => (touchStartXRef.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchStartXRef.current === null) return;
        const dx = e.changedTouches[0].clientX - touchStartXRef.current;
        touchStartXRef.current = null;
        if (Math.abs(dx) > 65) {
          if (dx < 0) goTo(currentIndex + 1);
          else goTo(currentIndex - 1);
        }
      }}
    >
      {/* Desktop Sidebar */}
      <div
        className="hidden lg:block w-80 shrink-0 h-screen sticky top-0"
        style={{ borderRight: `1px solid ${t.border}` }}
      >
        <HifzSidebar
          t={t}
          chapters={CHAPTERS}
          verses={VERSES}
          statusMap={statusMap}
          srMap={srMap}
          bookmarks={bookmarks}
          currentIndex={currentIndex}
          selectedChapterId={selectedChapterId}
          setSelectedChapterId={setSelectedChapterId}
          goTo={goTo}
          masteredCount={masteredCount}
          dueVerses={dueVerses}
          todayCount={todayCount}
          dailyGoal={dailyGoal}
          xp={xp}
          streak={streak}
          onOpenCert={() => setCertOpen(true)}
          onOpenTools={() => setToolsOpen(true)}
        />
      </div>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex"
          style={{ background: "rgba(0,0,0,0.55)" }}
          onClick={() => setMobileNavOpen(false)}
        >
          <div className="w-80 max-w-[85vw] h-full" onClick={(e) => e.stopPropagation()}>
            <HifzSidebar
              t={t}
              chapters={CHAPTERS}
              verses={VERSES}
              statusMap={statusMap}
              srMap={srMap}
              bookmarks={bookmarks}
              currentIndex={currentIndex}
              selectedChapterId={selectedChapterId}
              setSelectedChapterId={setSelectedChapterId}
              goTo={goTo}
              masteredCount={masteredCount}
              dueVerses={dueVerses}
              todayCount={todayCount}
              dailyGoal={dailyGoal}
              xp={xp}
              streak={streak}
              onOpenCert={() => {
                setMobileNavOpen(false);
                setCertOpen(true);
              }}
              onOpenTools={() => {
                setMobileNavOpen(false);
                setToolsOpen(true);
              }}
              onCloseMobile={() => setMobileNavOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header
          className="sticky top-0 z-20 px-4 sm:px-6 py-3 flex items-center justify-between gap-2"
          style={{ background: t.surface, borderBottom: `1px solid ${t.border}` }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg"
              style={{ background: t.surfaceAlt, color: t.ink }}
              aria-label="Open menu"
            >
              <Menu size={18} />
            </button>
            <div className="truncate">
              <div className="text-xs sm:text-sm font-extrabold truncate" style={{ color: t.ink }}>
                {verse.chapter}
              </div>
              <div
                dir="rtl"
                className="text-xs font-bold truncate"
                style={{ fontFamily: ARABIC_FONT, color: t.accent }}
              >
                {verse.arabicChapter}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!unlocked ? (
              <button
                onClick={() => setLicenseOpen(true)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-extrabold text-white flex items-center gap-1 shadow-sm"
                style={{ background: t.accent }}
                title="Unlock all 380 verses"
              >
                <Lock size={13} />
                <span className="hidden sm:inline">Unlock Full</span>
                <span className="sm:hidden">Unlock</span>
              </button>
            ) : (
              <span
                className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-extrabold"
                style={{ background: t.successSoft, color: t.success }}
                title="Full 380-Verse Edition Active"
              >
                <Unlock size={12} /> Full
              </span>
            )}

            <button
              onClick={() => setSearchOpen(true)}
              className="p-2 rounded-lg"
              style={{ background: t.surfaceAlt, color: t.ink }}
              title="Search all 380 verses"
            >
              <Search size={16} />
            </button>

            <button
              onClick={() => setShowTashkeel((v) => !v)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold"
              style={{
                background: showTashkeel ? t.accentSoft : t.surfaceAlt,
                color: showTashkeel ? t.accent : t.muted,
              }}
              title="Toggle Arabic diacritics"
            >
              تَشْكِيل
            </button>

            <button
              onClick={() => setFontSize((f) => (f === "M" ? "L" : f === "L" ? "XL" : "M"))}
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold"
              style={{ background: t.surfaceAlt, color: t.ink }}
              title="Cycle Arabic font size"
            >
              {fontSize}
            </button>

            {/* Theme Switcher */}
            <div className="relative">
              <button
                onClick={() => setThemeMenuOpen((v) => !v)}
                className="p-2 rounded-lg flex items-center gap-1 text-xs font-bold"
                style={{ background: t.accentSoft, color: t.accent }}
                title="Switch App Theme"
              >
                <Palette size={16} />
              </button>
              {themeMenuOpen && (
                <div
                  className="absolute right-0 mt-2 w-48 rounded-xl p-1.5 shadow-xl z-30"
                  style={{ background: t.surface, border: `1px solid ${t.border}` }}
                >
                  {Object.values(THEMES).map((th) => (
                    <button
                      key={th.id}
                      onClick={() => {
                        setThemeId(th.id);
                        setThemeMenuOpen(false);
                      }}
                      className="w-full px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-between"
                      style={{
                        background: themeId === th.id ? t.accentSoft : "transparent",
                        color: themeId === th.id ? t.accent : t.ink,
                      }}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="w-3.5 h-3.5 rounded-full"
                          style={{ background: th.swatch, border: `1px solid ${th.border}` }}
                        />
                        {th.name}
                      </span>
                      {themeId === th.id && <Check size={14} />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={() => setCertOpen(true)}
              className="lg:hidden p-2 rounded-lg"
              style={{ background: t.accent, color: "#FFFFFF" }}
              title="Hifz Certificate Studio"
            >
              <Award size={16} />
            </button>
          </div>
        </header>

        {/* Workspace */}
        <div className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 py-5 space-y-4">
          {/* End-of-Preview Banner on Verse 21 */}
          {!unlocked && verse.num === FREE_VERSE_LIMIT && (
            <div
              className="rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              style={{ background: t.accentSoft, border: `1px solid ${t.accent}` }}
            >
              <div className="text-xs sm:text-sm font-semibold" style={{ color: t.ink }}>
                You&apos;ve reached the final verse of the Free Preview (Prologue &amp; Chapters 1–5).
                Unlock all 380 verses &amp; offline audio to continue to Chapter 6.
              </div>
              <button
                onClick={() => setLicenseOpen(true)}
                className="px-4 py-2 rounded-xl text-xs font-extrabold text-white shrink-0 flex items-center justify-center gap-1.5"
                style={{ background: t.accent }}
              >
                <Lock size={13} /> Unlock Full (₦{PRICE_NGN.toLocaleString()})
              </button>
            </div>
          )}

          {/* Verse Navigator + Mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => goTo(currentIndex - 1)}
                disabled={currentIndex === 0}
                className="p-2 rounded-xl"
                style={{
                  background: t.surface,
                  border: `1px solid ${t.border}`,
                  color: t.ink,
                  opacity: currentIndex === 0 ? 0.35 : 1,
                }}
              >
                <ChevronLeft size={18} />
              </button>
              <div className="text-sm font-extrabold" style={{ color: t.ink }}>
                Verse {verse.num} <span style={{ color: t.muted }}>/ {VERSES.length}</span>
              </div>
              <button
                onClick={() => goTo(currentIndex + 1)}
                disabled={currentIndex === VERSES.length - 1}
                className="p-2 rounded-xl"
                style={{
                  background: t.surface,
                  border: `1px solid ${t.border}`,
                  color: t.ink,
                  opacity: currentIndex === VERSES.length - 1 ? 0.35 : 1,
                }}
              >
                <ChevronRight size={18} />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 rounded-xl" style={{ background: t.surfaceAlt }}>
              {[
                { id: "study", label: "Study", icon: BookOpen },
                { id: "cloze", label: "Cloze", icon: Brain },
                { id: "recall", label: "Recall", icon: Eye },
                { id: "teaser", label: "Teaser", icon: HelpCircle },
              ].map((m) => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    onClick={() => setMode(m.id)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1"
                    style={{
                      background: active ? t.surface : "transparent",
                      color: active ? t.ink : t.muted,
                    }}
                  >
                    <Icon size={13} />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* STUDY MODE */}
          {mode === "study" && (
            <div className="space-y-4">
              <div
                className="rounded-2xl p-5 sm:p-7 shadow-sm"
                style={{ background: t.surface, border: `1px solid ${t.border}` }}
              >
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span
                      className="px-2.5 py-1 rounded-lg text-xs font-extrabold"
                      style={{ background: t.accentSoft, color: t.accent }}
                    >
                      Bait #{verse.num}
                    </span>
                    {audioSource === "mp3" && (
                      <span
                        className="px-2 py-0.5 rounded-md text-[10px] font-bold"
                        style={{ background: t.successSoft, color: t.success }}
                      >
                        HD MP3
                      </span>
                    )}
                    {audioSource === "tts" && (
                      <span
                        className="px-2 py-0.5 rounded-md text-[10px] font-bold"
                        style={{ background: t.surfaceAlt, color: t.muted }}
                      >
                        Device TTS
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() =>
                      setBookmarks((prev) => ({ ...prev, [verse.num]: !prev[verse.num] }))
                    }
                    className="p-1.5 rounded-lg"
                    style={{
                      background: bookmarks[verse.num] ? t.accentSoft : t.surfaceAlt,
                      color: bookmarks[verse.num] ? t.accent : t.muted,
                    }}
                    title="Bookmark verse"
                  >
                    <Bookmark size={16} fill={bookmarks[verse.num] ? t.accent : "none"} />
                  </button>
                </div>

                {/* Classical Sadr ❖ 'Ajuz Prosody */}
                <div
                  dir="rtl"
                  className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 text-center py-4"
                  style={{ fontFamily: ARABIC_FONT, fontSize: arSize, lineHeight: 2.05, color: t.ink }}
                >
                  <div className="font-bold">{formatAr(verse.sadr)}</div>
                  <div style={{ color: t.accent, fontSize: "1.1rem" }}>❖</div>
                  <div className="font-bold">{formatAr(verse.ajuz)}</div>
                </div>

                {/* Refined 2nd Edition English Translation */}
                <p
                  className="mt-4 pt-4 text-sm sm:text-base font-medium leading-relaxed"
                  style={{ borderTop: `1px solid ${t.border}`, color: t.text }}
                >
                  {verse.translation}
                </p>

                {/* Hybrid Audio Bar */}
                <div
                  className="mt-5 pt-4 space-y-2.5"
                  style={{ borderTop: `1px solid ${t.border}` }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleReciteVerse}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5"
                      style={{ background: isPlaying && !chapterPlaying ? t.danger : t.accent }}
                    >
                      {isPlaying && !chapterPlaying ? <Square size={13} /> : <Volume2 size={14} />}
                      {isPlaying && !chapterPlaying
                        ? `Stop${repeatStatus ? ` (${repeatStatus})` : ""}`
                        : "Recite"}
                    </button>

                    <button
                      onClick={handlePlayChapter}
                      className="px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
                      style={{
                        background: chapterPlaying ? t.danger : t.surfaceAlt,
                        color: chapterPlaying ? "#FFFFFF" : t.ink,
                      }}
                    >
                      {chapterPlaying ? <Square size={13} /> : <Play size={13} />}
                      {chapterPlaying
                        ? `Stop Chapter${repeatStatus ? ` (${repeatStatus})` : ""}`
                        : "Play Chapter"}
                    </button>

                    <button
                      onClick={() =>
                        setSpeechRate((r) => (r === 1 ? 0.75 : r === 0.75 ? 1.25 : 1))
                      }
                      className="px-2.5 py-2 rounded-xl text-xs font-bold"
                      style={{ background: t.surfaceAlt, color: t.ink }}
                      title="Playback Speed"
                    >
                      {speechRate}×
                    </button>

                    <button
                      onClick={() => setLoopCount((l) => (l === 1 ? 3 : l === 3 ? 5 : 1))}
                      className="px-2.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1"
                      style={{
                        background: loopCount > 1 ? t.accentSoft : t.surfaceAlt,
                        color: loopCount > 1 ? t.accent : t.ink,
                      }}
                      title="Repeat each verse for Hifz"
                    >
                      <RotateCw size={12} /> {loopCount}× Verse
                    </button>

                    <button
                      onClick={() => setLoopChapter((v) => !v)}
                      className="px-2.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1"
                      style={{
                        background: loopChapter ? t.successSoft : t.surfaceAlt,
                        color: loopChapter ? t.success : t.ink,
                      }}
                      title="Loop entire chapter continuously"
                    >
                      <Repeat size={12} /> {loopChapter ? "Chapter Loop ON" : "Loop Ch."}
                    </button>
                  </div>

                  {audioSource === "no-tts-voice" && (
                    <div
                      className="p-2.5 rounded-xl text-xs font-medium"
                      style={{ background: t.dangerSoft, color: t.danger }}
                    >
                      No MP3 found in <code>public/audio/</code> and no Arabic TTS voice detected on
                      this browser. Run <code>python generate_audio.py</code> to generate crisp HD
                      Arabic MP3s for all 380 verses.
                    </div>
                  )}
                </div>
              </div>

              {/* Action Row */}
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => {
                    markStatus(verse.num, "reviewing", 5);
                    setMode("cloze");
                  }}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-white flex items-center gap-1.5"
                  style={{ background: t.ink }}
                >
                  <Check size={14} /> Mark Reviewed &rarr; Cloze
                </button>
                <button
                  onClick={() => markStatus(verse.num, "mastered", 15)}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5"
                  style={{
                    background: statusMap[verse.num] === "mastered" ? t.success : t.successSoft,
                    color: statusMap[verse.num] === "mastered" ? "#FFFFFF" : t.success,
                  }}
                >
                  <Sparkles size={14} />
                  {statusMap[verse.num] === "mastered" ? "Mastered" : "Mark Mastered"}
                </button>
              </div>

              {/* Personal Study Note */}
              <div
                className="rounded-2xl p-4"
                style={{ background: t.surface, border: `1px solid ${t.border}` }}
              >
                <label className="block text-xs font-bold mb-1.5" style={{ color: t.ink }}>
                  Personal Study Note (Bait #{verse.num})
                </label>
                <textarea
                  rows={2}
                  value={notes[verse.num] || ""}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [verse.num]: e.target.value }))}
                  placeholder="Write your own parsing notes, Qur'anic parallels, or reminders..."
                  className="w-full px-3 py-2 rounded-lg text-xs font-medium"
                  style={{ background: t.bg, color: t.text, border: `1px solid ${t.border}` }}
                />
              </div>

              {/* Chapter Study Guide */}
              {chapter?.studyGuide?.length > 0 && (
                <div
                  className="rounded-2xl overflow-hidden"
                  style={{ background: t.surface, border: `1px solid ${t.border}` }}
                >
                  <button
                    onClick={() => setShowGuide((v) => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between text-xs font-extrabold"
                    style={{ background: t.surfaceAlt, color: t.ink }}
                  >
                    <span>2nd Edition Study Guide — {chapter.title}</span>
                    <span>{showGuide ? "Hide" : "Show"}</span>
                  </button>
                  {showGuide && (
                    <ul className="p-4 space-y-2 text-xs sm:text-sm leading-relaxed list-disc pl-8">
                      {chapter.studyGuide.map((pt, i) => (
                        <li key={i} style={{ color: t.text }}>
                          {pt}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          )}

          {/* CLOZE MODE */}
          {mode === "cloze" && cloze && (
            <div
              className="rounded-2xl p-5 sm:p-7 space-y-5"
              style={{ background: t.surface, border: `1px solid ${t.border}` }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: t.muted }}>
                  Cloze Hifz Drill
                </span>
                <div className="flex gap-1 p-0.5 rounded-lg" style={{ background: t.surfaceAlt }}>
                  <button
                    onClick={() => {
                      setClozeType("word");
                      setClozePick(null);
                    }}
                    className="px-2.5 py-1 rounded-md text-xs font-bold"
                    style={{
                      background: clozeType === "word" ? t.surface : "transparent",
                      color: clozeType === "word" ? t.ink : t.muted,
                    }}
                  >
                    Missing Word
                  </button>
                  <button
                    onClick={() => {
                      setClozeType("ajuz");
                      setClozePick(null);
                    }}
                    className="px-2.5 py-1 rounded-md text-xs font-bold"
                    style={{
                      background: clozeType === "ajuz" ? t.surface : "transparent",
                      color: clozeType === "ajuz" ? t.ink : t.muted,
                    }}
                  >
                    Complete &apos;Ajuz
                  </button>
                </div>
              </div>

              {cloze.mode === "word" ? (
                <p
                  dir="rtl"
                  className="text-center font-bold py-2"
                  style={{ fontFamily: ARABIC_FONT, fontSize: arSize, lineHeight: 2.1, color: t.ink }}
                >
                  {cloze.words.map((w, idx) =>
                    idx === cloze.blankIdx ? (
                      <span
                        key={idx}
                        className="inline-block mx-1.5 px-4 rounded-lg"
                        style={{
                          borderBottom: `3px dashed ${t.accent}`,
                          background: t.accentSoft,
                          color: t.accent,
                        }}
                      >
                        {clozePick ? formatAr(cloze.correct) : "______"}
                      </span>
                    ) : (
                      <span key={idx}> {formatAr(w)} </span>
                    )
                  )}
                </p>
              ) : (
                <div
                  dir="rtl"
                  className="text-center py-2 space-y-2"
                  style={{ fontFamily: ARABIC_FONT, fontSize: arSize, lineHeight: 2.0, color: t.ink }}
                >
                  <div className="font-bold">{formatAr(cloze.promptSadr)} ❖</div>
                  <div
                    className="inline-block px-5 py-1 rounded-xl font-bold"
                    style={{
                      border: `2px dashed ${t.accent}`,
                      background: t.accentSoft,
                      color: t.accent,
                    }}
                  >
                    {clozePick ? formatAr(cloze.correct) : "........................"}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {cloze.options.map((opt, idx) => {
                  const isCorrect = opt === cloze.correct;
                  const isChosen = opt === clozePick;
                  let bg = t.bg;
                  let border = t.border;
                  let color = t.ink;
                  if (clozePick) {
                    if (isCorrect) {
                      bg = t.successSoft;
                      border = t.success;
                      color = t.success;
                    } else if (isChosen) {
                      bg = t.dangerSoft;
                      border = t.danger;
                      color = t.danger;
                    }
                  }
                  return (
                    <button
                      key={idx}
                      dir="rtl"
                      onClick={() => {
                        if (clozePick) return;
                        setClozePick(opt);
                        if (isCorrect) markStatus(verse.num, "mastered", 15);
                      }}
                      className="px-4 py-3 rounded-xl font-bold text-center"
                      style={{
                        background: bg,
                        border: `1.5px solid ${border}`,
                        color,
                        fontFamily: ARABIC_FONT,
                        fontSize: cloze.mode === "ajuz" ? "1.25rem" : "1.45rem",
                      }}
                    >
                      {formatAr(opt)}
                    </button>
                  );
                })}
              </div>

              {clozePick && (
                <div
                  className="pt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{ borderTop: `1px solid ${t.border}` }}
                >
                  <p className="text-xs sm:text-sm italic" style={{ color: t.text }}>
                    {verse.translation}
                  </p>
                  {clozePick !== cloze.correct ? (
                    <button
                      onClick={() => setClozePick(null)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white shrink-0"
                      style={{ background: t.accent }}
                    >
                      Try Again
                    </button>
                  ) : (
                    <button
                      onClick={() => goTo(currentIndex + 1)}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white shrink-0"
                      style={{ background: t.success }}
                    >
                      Next Verse &rarr;
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* RECALL (SM-2 SPACED REPETITION) */}
          {mode === "recall" && (
            <div
              className="rounded-2xl p-5 sm:p-7 space-y-5 text-center"
              style={{ background: t.surface, border: `1px solid ${t.border}` }}
            >
              <div className="text-xs font-bold uppercase tracking-wider" style={{ color: t.muted }}>
                Blind Recall &middot; Press Space to Reveal
              </div>

              <p className="text-sm sm:text-base font-semibold" style={{ color: t.text }}>
                {verse.translation}
              </p>

              <div
                dir="rtl"
                className="p-4 rounded-xl"
                style={{ background: t.bg, border: `1px dashed ${t.border}` }}
              >
                {!recallRevealed ? (
                  <div className="space-y-3 py-3">
                    <div
                      className="text-sm font-bold opacity-75"
                      style={{ fontFamily: ARABIC_FONT, color: t.muted }}
                    >
                      Hint (Sadr): {formatAr(verse.sadr.split(" ").slice(0, 2).join(" "))} ...
                    </div>
                    <button
                      onClick={() => setRecallRevealed(true)}
                      className="px-5 py-2.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5"
                      style={{ background: t.ink, fontFamily: "system-ui" }}
                    >
                      <Eye size={14} /> Reveal Full Couplet
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div
                      style={{ fontFamily: ARABIC_FONT, fontSize: arSize, lineHeight: 2.0, color: t.ink }}
                      className="font-bold"
                    >
                      {formatAr(verse.sadr)} <span style={{ color: t.accent }}>❖</span>{" "}
                      {formatAr(verse.ajuz)}
                    </div>
                    <button
                      onClick={handleReciteVerse}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5"
                      style={{
                        background: t.accentSoft,
                        color: t.accent,
                        fontFamily: "system-ui",
                      }}
                    >
                      <Volume2 size={13} /> Listen &amp; Verify Pronunciation
                    </button>
                  </div>
                )}
              </div>

              {recallRevealed && (
                <div className="space-y-2">
                  <div className="text-xs font-bold" style={{ color: t.muted }}>
                    Grade your recall (SM-2 schedules your next review):
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { label: "Again (1d)", q: 1, bg: t.dangerSoft, fg: t.danger, st: "reviewing" },
                      { label: "Hard", q: 3, bg: t.accentSoft, fg: t.accent, st: "reviewing" },
                      { label: "Good", q: 4, bg: t.successSoft, fg: t.success, st: "mastered" },
                      { label: "Easy", q: 5, bg: t.success, fg: "#FFFFFF", st: "mastered" },
                    ].map((btn) => (
                      <button
                        key={btn.q}
                        onClick={() => {
                          setSrMap((prev) => ({
                            ...prev,
                            [verse.num]: sm2Update(prev[verse.num], btn.q),
                          }));
                          markStatus(verse.num, btn.st, btn.q >= 4 ? 15 : 5);
                          goTo(currentIndex + 1);
                        }}
                        className="py-2.5 rounded-xl text-xs font-bold"
                        style={{ background: btn.bg, color: btn.fg }}
                      >
                        {btn.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* BRAIN TEASER MODE */}
          {mode === "teaser" && (
            <div
              className="rounded-2xl p-5 sm:p-7 space-y-4"
              style={{ background: t.surface, border: `1px solid ${t.border}` }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: t.accent }}>
                  Chapter Brain Teaser &middot; {chapter?.title}
                </span>
                {solvedTeasers[chapter?.id] && (
                  <span
                    className="px-2.5 py-0.5 rounded-full text-xs font-bold"
                    style={{ background: t.successSoft, color: t.success }}
                  >
                    Solved (+25 XP)
                  </span>
                )}
              </div>

              {chapter?.brainTeaser?.question ? (
                <>
                  <p className="text-sm sm:text-base font-bold leading-relaxed" style={{ color: t.ink }}>
                    {chapter.brainTeaser.question}
                  </p>

                  {!teaserRevealed ? (
                    <button
                      onClick={() => {
                        setTeaserRevealed(true);
                        if (!solvedTeasers[chapter.id]) {
                          setSolvedTeasers((prev) => ({ ...prev, [chapter.id]: true }));
                          recordTodayActivity(25);
                        }
                      }}
                      className="px-5 py-2.5 rounded-xl text-xs font-bold text-white inline-flex items-center gap-1.5"
                      style={{ background: t.accent }}
                    >
                      <Eye size={14} /> Reveal Scholar&apos;s Answer (+25 XP)
                    </button>
                  ) : (
                    <div
                      className="p-4 rounded-xl text-sm leading-relaxed font-medium"
                      style={{ background: t.successSoft, color: t.ink, border: `1px solid ${t.success}` }}
                    >
                      {chapter.brainTeaser.answer}
                    </div>
                  )}
                </>
              ) : (
                <p className="text-sm" style={{ color: t.muted }}>
                  No brain teaser extracted for this section.
                </p>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Global Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-14"
          style={{ background: "rgba(0,0,0,0.65)" }}
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl overflow-hidden shadow-2xl"
            style={{ background: t.surface, border: `1px solid ${t.border}` }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 flex items-center gap-2" style={{ borderBottom: `1px solid ${t.border}` }}>
              <Search size={18} color={t.muted} />
              <input
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search verse #, Arabic (with/without Tashkeel), or English..."
                className="flex-1 bg-transparent outline-none text-sm font-semibold"
                style={{ color: t.ink }}
              />
              <button onClick={() => setSearchOpen(false)} style={{ color: t.muted }}>
                <X size={18} />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y" style={{ borderColor: t.border }}>
              {searchResults.map((r) => {
                const locked = !unlocked && isVerseLocked(r.num);
                return (
                  <button
                    key={r.num}
                    onClick={() => {
                      setSearchOpen(false);
                      const idx = VERSES.findIndex((v) => v.num === r.num);
                      if (idx !== -1) goTo(idx);
                    }}
                    className="w-full p-3.5 text-left hover:opacity-90"
                    style={{ background: t.surface }}
                  >
                    <div className="flex items-center justify-between text-xs font-bold mb-1">
                      <span className="flex items-center gap-1.5" style={{ color: t.accent }}>
                        Verse #{r.num}
                        {locked && (
                          <span
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px]"
                            style={{ background: t.accentSoft, color: t.accent }}
                          >
                            <Lock size={10} /> Full
                          </span>
                        )}
                      </span>
                      <span style={{ color: t.muted }}>{r.chapter}</span>
                    </div>
                    <div
                      dir="rtl"
                      className="text-base font-bold mb-1"
                      style={{ fontFamily: ARABIC_FONT, color: t.ink }}
                    >
                      {r.sadr} ❖ {r.ajuz}
                    </div>
                    <div className="text-xs truncate" style={{ color: t.muted }}>
                      {r.translation}
                    </div>
                  </button>
                );
              })}
              {searchQuery && searchResults.length === 0 && (
                <div className="p-6 text-center text-xs" style={{ color: t.muted }}>
                  No matching verses found.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tools, Goal, Audio Voice & Backup Modal */}
      {toolsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: "rgba(0,0,0,0.65)" }}
          onClick={() => setToolsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl p-5 space-y-4 shadow-2xl"
            style={{ background: t.surface, border: `1px solid ${t.border}` }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base" style={{ color: t.ink }}>
                Hifz Settings &amp; Audio
              </h3>
              <button onClick={() => setToolsOpen(false)} style={{ color: t.muted }}>
                <X size={18} />
              </button>
            </div>

            {/* Edition License Status */}
            <div
              className="p-3 rounded-xl text-xs font-bold flex items-center justify-between gap-2"
              style={{
                background: unlocked ? t.successSoft : t.accentSoft,
                color: unlocked ? t.success : t.accent,
              }}
            >
              <span className="flex items-center gap-1.5">
                {unlocked ? <Unlock size={14} /> : <Lock size={14} />}
                {unlocked ? "Full Edition Active (All 380 Verses)" : `Free Preview (Verses 1–${FREE_VERSE_LIMIT})`}
              </span>
              {!unlocked && (
                <button
                  onClick={() => {
                    setToolsOpen(false);
                    setLicenseOpen(true);
                  }}
                  className="px-2.5 py-1 rounded-lg text-white font-extrabold shrink-0"
                  style={{ background: t.accent }}
                >
                  Unlock
                </button>
              )}
            </div>

            <div
              className="p-3 rounded-xl text-xs font-bold flex items-center justify-between"
              style={{ background: t.successSoft, color: t.success }}
            >
              <span>Dataset Integrity</span>
              <span>
                {VERSES.length} / 380 Verses &middot; {CHAPTERS.length} Sections
              </span>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: t.ink }}>
                Daily Hifz Goal (verses/day): {dailyGoal}
              </label>
              <input
                type="range"
                min={3}
                max={30}
                value={dailyGoal}
                onChange={(e) => setDailyGoal(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: t.ink }}>
                Device TTS Fallback Voice (when MP3 is missing)
              </label>
              <select
                value={preferredVoice}
                onChange={(e) => setPreferredVoice(e.target.value)}
                className="w-full px-2.5 py-2 rounded-lg text-xs font-semibold"
                style={{ background: t.bg, color: t.ink, border: `1px solid ${t.border}` }}
              >
                <option value="">Auto (Prefer ar-SA)</option>
                {arabicVoices.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
              <p className="text-[11px] mt-1" style={{ color: t.muted }}>
                Local MP3s in <code>public/audio/001.mp3–380.mp3</code> always take priority over
                device TTS.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                onClick={exportBackup}
                className="py-2.5 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5"
                style={{ background: t.ink }}
              >
                <Download size={14} /> Export JSON
              </button>
              <label
                className="py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ background: t.surfaceAlt, color: t.ink }}
              >
                <Upload size={14} /> Restore JSON
                <input type="file" accept="application/json" className="hidden" onChange={importBackup} />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Customisable Certificate Studio Modal */}
      {certOpen && (
        <CertificateModal
          t={t}
          masteredCount={masteredCount}
          totalVerses={VERSES.length}
          completedChapters={completedChaptersCount}
          totalChapters={CHAPTERS.length}
          xp={xp}
          onClose={() => setCertOpen(false)}
        />
      )}

      {/* Paystack + Offline Activation Key Modal */}
      <LicenseModal
        isOpen={licenseOpen}
        onClose={() => setLicenseOpen(false)}
        onUnlocked={() => setUnlocked(true)}
      />
    </div>
  );
}