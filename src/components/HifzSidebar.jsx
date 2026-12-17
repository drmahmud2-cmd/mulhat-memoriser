import { useMemo, useState } from "react";
import { Award, Bookmark, Clock, Feather, Flame, Settings, Target } from "lucide-react";
import { isDueToday } from "../themes";

export default function HifzSidebar({
  t,
  chapters,
  verses,
  statusMap,
  srMap,
  bookmarks,
  currentIndex,
  selectedChapterId,
  setSelectedChapterId,
  goTo,
  masteredCount,
  dueVerses,
  todayCount,
  dailyGoal,
  xp,
  streak,
  onOpenCert,
  onOpenTools,
  onCloseMobile,
}) {
  const [viewTab, setViewTab] = useState("chapter"); // chapter | all | due | saved
  const [milestoneStart, setMilestoneStart] = useState(1);

  const chapterVerses = useMemo(
    () => verses.filter((v) => v.chapterId === selectedChapterId),
    [verses, selectedChapterId]
  );

  const milestoneRanges = useMemo(() => {
    const out = [];
    for (let s = 1; s <= verses.length; s += 50) {
      out.push({ start: s, end: Math.min(s + 49, verses.length) });
    }
    return out;
  }, [verses.length]);

  const milestoneVerses = useMemo(
    () => verses.filter((v) => v.num >= milestoneStart && v.num < milestoneStart + 50),
    [verses, milestoneStart]
  );

  const savedVerses = useMemo(
    () => verses.filter((v) => bookmarks[v.num]),
    [verses, bookmarks]
  );

  const handleJump = (verseNum) => {
    const idx = verses.findIndex((v) => v.num === verseNum);
    if (idx !== -1) {
      goTo(idx);
      onCloseMobile?.();
    }
  };

  const renderTile = (v) => {
    const status = statusMap[v.num] || "new";
    const active = verses[currentIndex]?.num === v.num;
    const due = isDueToday(srMap[v.num]);
    const bg =
      status === "mastered"
        ? t.success
        : status === "reviewing"
        ? t.accentSoft
        : t.surfaceAlt;
    const color =
      status === "mastered" ? "#FFFFFF" : status === "reviewing" ? t.accent : t.muted;

    return (
      <button
        key={v.num}
        onClick={() => handleJump(v.num)}
        className="relative h-8 rounded-lg text-xs font-bold transition-transform active:scale-95"
        style={{
          background: bg,
          color,
          border: active ? `2px solid ${t.ink}` : "1px solid transparent",
        }}
        title={`Verse ${v.num} (${v.chapter})`}
      >
        {v.num}
        {due && (
          <span
            className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full"
            style={{ background: t.danger }}
          />
        )}
      </button>
    );
  };

  const pct = verses.length ? Math.round((masteredCount / verses.length) * 100) : 0;
  const goalPct = Math.min(100, Math.round((todayCount / Math.max(1, dailyGoal)) * 100));

  return (
    <aside
      className="h-full flex flex-col p-4 overflow-y-auto"
      style={{ background: t.sidebarBg, color: t.text }}
    >
      {/* Brand */}
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <Feather size={18} color={t.accent} />
          <span
            className="text-sm font-bold tracking-wide"
            style={{ color: t.ink, fontFamily: "Georgia, serif" }}
          >
            MULHAT MEMORISER
          </span>
        </div>
        <button
          onClick={onOpenTools}
          className="p-1.5 rounded-lg"
          style={{ background: t.surfaceAlt, color: t.ink }}
          title="Tools, Daily Goal & Backup"
        >
          <Settings size={15} />
        </button>
      </div>
      <p className="text-xs font-medium mb-4" style={{ color: t.muted }}>
        2nd Edition &middot; {verses.length} Verses &middot; {chapters.length} Sections
      </p>

      {/* Stats Strip */}
      <div className="grid grid-cols-3 gap-2 mb-3">
        <div
          className="rounded-xl p-2 text-center"
          style={{ background: t.surface, border: `1px solid ${t.border}` }}
        >
          <div className="text-xs font-extrabold" style={{ color: t.success }}>
            {masteredCount}/{verses.length}
          </div>
          <div className="text-[10px] font-semibold" style={{ color: t.muted }}>
            Mastered
          </div>
        </div>
        <div
          className="rounded-xl p-2 text-center"
          style={{ background: t.surface, border: `1px solid ${t.border}` }}
        >
          <div className="text-xs font-extrabold flex items-center justify-center gap-0.5" style={{ color: t.accent }}>
            <Flame size={12} /> {streak}d
          </div>
          <div className="text-[10px] font-semibold" style={{ color: t.muted }}>
            Streak
          </div>
        </div>
        <div
          className="rounded-xl p-2 text-center"
          style={{ background: t.surface, border: `1px solid ${t.border}` }}
        >
          <div className="text-xs font-extrabold" style={{ color: t.ink }}>
            {xp}
          </div>
          <div className="text-[10px] font-semibold" style={{ color: t.muted }}>
            XP
          </div>
        </div>
      </div>

      {/* Overall + Daily Goal Progress */}
      <div
        className="rounded-xl p-3 mb-3 space-y-2.5"
        style={{ background: t.surface, border: `1px solid ${t.border}` }}
      >
        <div>
          <div className="flex justify-between text-xs font-bold mb-1">
            <span style={{ color: t.ink }}>Overall Hifz</span>
            <span style={{ color: t.success }}>{pct}%</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: t.surfaceAlt }}>
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${pct}%`, background: t.success }}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs font-bold mb-1">
            <span className="flex items-center gap-1" style={{ color: t.ink }}>
              <Target size={12} color={t.accent} /> Today&apos;s Goal
            </span>
            <span style={{ color: t.accent }}>
              {todayCount}/{dailyGoal}
            </span>
          </div>
          <div className="h-1.5 rounded-full overflow-hidden" style={{ background: t.surfaceAlt }}>
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${goalPct}%`, background: t.accent }}
            />
          </div>
        </div>
      </div>

      {/* Navigation Mode Pills */}
      <div className="grid grid-cols-4 gap-1 p-1 rounded-xl mb-3" style={{ background: t.surfaceAlt }}>
        {[
          { id: "chapter", label: "Chap." },
          { id: "all", label: "380" },
          { id: "due", label: `Due(${dueVerses.length})` },
          { id: "saved", label: "Saved" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setViewTab(tab.id)}
            className="py-1.5 rounded-lg text-[11px] font-bold"
            style={{
              background: viewTab === tab.id ? t.surface : "transparent",
              color: viewTab === tab.id ? t.ink : t.muted,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Verse Grid Area */}
      <div
        className="flex-1 rounded-xl p-3 mb-3 overflow-y-auto min-h-[200px]"
        style={{ background: t.surface, border: `1px solid ${t.border}` }}
      >
        {viewTab === "chapter" && (
          <>
            <select
              value={selectedChapterId}
              onChange={(e) => {
                const cid = e.target.value;
                setSelectedChapterId(cid);
                const firstIdx = verses.findIndex((v) => v.chapterId === cid);
                if (firstIdx !== -1) goTo(firstIdx);
              }}
              className="w-full mb-3 px-2.5 py-2 rounded-lg text-xs font-bold"
              style={{ background: t.bg, color: t.ink, border: `1px solid ${t.border}` }}
            >
              {chapters.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.title}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-5 gap-1.5">{chapterVerses.map(renderTile)}</div>
          </>
        )}

        {viewTab === "all" && (
          <>
            <div className="flex flex-wrap gap-1 mb-3">
              {milestoneRanges.map((r) => (
                <button
                  key={r.start}
                  onClick={() => setMilestoneStart(r.start)}
                  className="px-2 py-1 rounded-md text-[10px] font-bold"
                  style={{
                    background: milestoneStart === r.start ? t.accent : t.surfaceAlt,
                    color: milestoneStart === r.start ? "#FFFFFF" : t.ink,
                  }}
                >
                  {r.start}-{r.end}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-1.5">{milestoneVerses.map(renderTile)}</div>
          </>
        )}

        {viewTab === "due" && (
          <div>
            {dueVerses.length === 0 ? (
              <div className="text-center py-6 text-xs" style={{ color: t.muted }}>
                <Clock size={20} className="mx-auto mb-1.5 opacity-60" />
                No verses due right now. Grade verses in <strong>Recall</strong> to schedule SM-2 reviews.
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-1.5">{dueVerses.map(renderTile)}</div>
            )}
          </div>
        )}

        {viewTab === "saved" && (
          <div>
            {savedVerses.length === 0 ? (
              <div className="text-center py-6 text-xs" style={{ color: t.muted }}>
                <Bookmark size={20} className="mx-auto mb-1.5 opacity-60" />
                Tap the bookmark icon on any verse to save it here.
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-1.5">{savedVerses.map(renderTile)}</div>
            )}
          </div>
        )}
      </div>

      {/* Certificate Studio CTA */}
      <button
        onClick={onOpenCert}
        className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-2 shadow-sm"
        style={{ background: t.accent }}
      >
        <Award size={16} />
        Hifz Certificate Studio
      </button>
    </aside>
  );
}