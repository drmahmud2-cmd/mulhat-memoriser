import { useEffect, useRef, useState } from "react";
import {
  Award,
  Download,
  FileText,
  Image as ImageIcon,
  PenTool,
  Printer,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { ARABIC_FONT, CERT_PALETTES, getRank, safeLoad, safeSave } from "../themes";

const DEFAULT_CONFIG = {
  studentName: "",
  certTitle: "Certificate of Hifz Achievement",
  institution: "Al-Mahmudiyya Arabic Grammar Circle",
  instructorName: "Dr. Muhammad Abdullahi Mahmud",
  instructorRole: "Author & Grammar Instructor",
  scopeMode: "auto",
  customScope: "Complete 380 Verses of Mulhat al-I'rab (2nd Edition)",
  rankMode: "auto",
  customRank: "Hafiz of al-Mulhah",
  issueDate: new Date().toISOString().slice(0, 10),
  serialNo: `MLH-2026-${String(Math.floor(1000 + Math.random() * 9000))}`,
  dedication: "May Allah bless this knowledge and make it a key to understanding the Noble Qur'an.",
  paletteId: "gold",
  logoData: "",
  sigData: "",
  sigHeight: 54,
  blendSigBg: true,
};

function resizeImageFile(file, maxW, maxH) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL("image/png"));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function makeTransparentWhiteCanvas(img) {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  const px = data.data;
  for (let i = 0; i < px.length; i += 4) {
    const r = px[i];
    const g = px[i + 1];
    const b = px[i + 2];
    if (r > 225 && g > 225 && b > 225) {
      px[i + 3] = 0;
    }
  }
  ctx.putImageData(data, 0, 0);
  return c;
}

export default function CertificateModal({
  t,
  masteredCount,
  totalVerses,
  completedChapters,
  totalChapters,
  xp,
  onClose,
}) {
  const [cfg, setCfg] = useState(() => ({
    ...DEFAULT_CONFIG,
    ...safeLoad("mulhat_cert_studio_v2", {}),
  }));
  const [mobileTab, setMobileTab] = useState("preview");
  const [drawOpen, setDrawOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const drawCanvasRef = useRef(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    safeSave("mulhat_cert_studio_v2", cfg);
  }, [cfg]);

  const pal = CERT_PALETTES[cfg.paletteId] || CERT_PALETTES.gold;
  const studentDisplay = cfg.studentName.trim() || "Student of Knowledge";
  const autoRank = getRank(masteredCount, totalVerses);
  const displayRank = cfg.rankMode === "custom" ? cfg.customRank || autoRank : autoRank;
  const autoScope = `${masteredCount} of ${totalVerses} Verses · ${completedChapters} of ${totalChapters} Chapters`;
  const displayScope = cfg.scopeMode === "custom" ? cfg.customScope || autoScope : autoScope;

  const update = (field, val) => setCfg((prev) => ({ ...prev, [field]: val }));

  const handleLogoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await resizeImageFile(file, 360, 360);
    update("logoData", dataUrl);
    setStatusMsg("Institution logo uploaded.");
  };

  const handleSigUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await resizeImageFile(file, 520, 200);
    update("sigData", dataUrl);
    setDrawOpen(false);
    setStatusMsg("Instructor signature uploaded.");
  };

  // Signature drawing pad handlers
  const getPoint = (e) => {
    const rect = drawCanvasRef.current.getBoundingClientRect();
    const touch = e.touches?.[0];
    const clientX = touch ? touch.clientX : e.clientX;
    const clientY = touch ? touch.clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * drawCanvasRef.current.width,
      y: ((clientY - rect.top) / rect.height) * drawCanvasRef.current.height,
    };
  };

  const startDraw = (e) => {
    drawingRef.current = true;
    const ctx = drawCanvasRef.current.getContext("2d");
    const pt = getPoint(e);
    ctx.strokeStyle = "#16113D";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const moveDraw = (e) => {
    if (!drawingRef.current) return;
    const ctx = drawCanvasRef.current.getContext("2d");
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const endDraw = () => {
    drawingRef.current = false;
  };

  const clearPad = () => {
    const c = drawCanvasRef.current;
    if (!c) return;
    c.getContext("2d").clearRect(0, 0, c.width, c.height);
  };

  const saveDrawnSig = () => {
    const c = drawCanvasRef.current;
    if (!c) return;
    update("sigData", c.toDataURL("image/png"));
    update("blendSigBg", false);
    setDrawOpen(false);
    setStatusMsg("Drawn signature applied.");
  };

  const handlePrint = () => {
    setStatusMsg("Opening print dialog...");
    window.print();
  };

  const handleExportPng = async () => {
    try {
      setStatusMsg("Rendering high-res PNG...");
      const W = 1600;
      const H = 1120;
      const c = document.createElement("canvas");
      c.width = W;
      c.height = H;
      const ctx = c.getContext("2d");

      // Background & ornate double border
      ctx.fillStyle = pal.bg;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = pal.outer;
      ctx.lineWidth = 10;
      ctx.strokeRect(36, 36, W - 72, H - 72);
      ctx.strokeStyle = pal.inner;
      ctx.lineWidth = 3;
      ctx.strokeRect(56, 56, W - 112, H - 112);

      let cursorY = 120;
      if (cfg.logoData) {
        try {
          const logoImg = await loadImage(cfg.logoData);
          const lh = 92;
          const lw = (logoImg.width / logoImg.height) * lh;
          ctx.drawImage(logoImg, (W - lw) / 2, cursorY - 40, lw, lh);
          cursorY += 74;
        } catch {
          // skip invalid image
        }
      }

      ctx.textAlign = "center";
      ctx.fillStyle = pal.accent;
      ctx.font = "700 40px 'Amiri', Georgia, serif";
      ctx.fillText("تَيْسِيرُ مُلْحَةِ الْإِعْرَابِ  ❖  شَهَادَةُ الْحِفْظِ", W / 2, cursorY);

      cursorY += 54;
      ctx.fillStyle = pal.ink;
      ctx.font = "700 26px Georgia, serif";
      ctx.fillText(cfg.institution.toUpperCase(), W / 2, cursorY);

      cursorY += 62;
      ctx.font = "700 52px Georgia, serif";
      ctx.fillText(cfg.certTitle, W / 2, cursorY);

      cursorY += 52;
      ctx.fillStyle = pal.body;
      ctx.font = "italic 26px Georgia, serif";
      ctx.fillText("This certifies with honor that", W / 2, cursorY);

      cursorY += 86;
      ctx.fillStyle = pal.ink;
      ctx.font = "700 66px Georgia, serif";
      ctx.fillText(studentDisplay, W / 2, cursorY);

      // Underline under student name
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(W / 2 - 310, cursorY + 20);
      ctx.lineTo(W / 2 + 310, cursorY + 20);
      ctx.stroke();

      cursorY += 74;
      ctx.fillStyle = pal.body;
      ctx.font = "28px Georgia, serif";
      ctx.fillText(
        "has diligently studied and memorised Mulhat al-I'rab Made Easy (2nd Edition)",
        W / 2,
        cursorY
      );

      cursorY += 52;
      ctx.fillStyle = pal.accent;
      ctx.font = "700 32px Georgia, serif";
      ctx.fillText(`${displayRank}  •  ${displayScope}  •  ${xp} XP`, W / 2, cursorY);

      cursorY += 58;
      ctx.fillStyle = pal.body;
      ctx.font = "italic 23px Georgia, serif";
      ctx.fillText(cfg.dedication, W / 2, cursorY);

      // Footer signature & metadata
      const footY = H - 155;
      ctx.textAlign = "left";
      ctx.fillStyle = pal.ink;
      ctx.font = "700 22px Georgia, serif";
      ctx.fillText(`Date: ${cfg.issueDate}`, 120, footY + 46);
      ctx.font = "20px monospace";
      ctx.fillStyle = pal.body;
      ctx.fillText(`Serial: ${cfg.serialNo}`, 120, footY + 80);

      // Right-aligned Instructor Signature block
      const sigCenterX = W - 340;
      if (cfg.sigData) {
        try {
          const rawSig = await loadImage(cfg.sigData);
          const source = cfg.blendSigBg ? makeTransparentWhiteCanvas(rawSig) : rawSig;
          const sh = Math.round(cfg.sigHeight * 1.7);
          const sw = (source.width / source.height) * sh;
          ctx.drawImage(source, sigCenterX - sw / 2, footY - sh + 16, sw, sh);
        } catch {
          // ignore
        }
      }
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sigCenterX - 200, footY + 22);
      ctx.lineTo(sigCenterX + 200, footY + 22);
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = pal.ink;
      ctx.font = "700 24px Georgia, serif";
      ctx.fillText(cfg.instructorName, sigCenterX, footY + 56);
      ctx.fillStyle = pal.body;
      ctx.font = "20px Georgia, serif";
      ctx.fillText(cfg.instructorRole, sigCenterX, footY + 86);

      const url = c.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `mulhat-hifz-certificate-${studentDisplay.toLowerCase().replace(/\s+/g, "-")}.png`;
      a.click();
      setStatusMsg("High-Res PNG downloaded.");
    } catch {
      setStatusMsg("Could not export PNG. Try Download Printable HTML.");
    }
  };

  const handleExportHtml = () => {
    const logoTag = cfg.logoData
      ? `<img src="${cfg.logoData}" alt="Logo" style="height:74px;margin:0 auto 12px;display:block;object-fit:contain;" />`
      : "";
    const sigTag = cfg.sigData
      ? `<img src="${cfg.sigData}" alt="Signature" style="height:${cfg.sigHeight}px;margin:0 auto 4px;display:block;object-fit:contain;${
          cfg.blendSigBg ? "mix-blend-mode:multiply;" : ""
        }" />`
      : `<div style="height:48px;"></div>`;

    const lines = [
      "<!doctype html>",
      '<html lang="en"><head><meta charset="utf-8" />',
      `<title>${cfg.certTitle} — ${studentDisplay}</title>`,
      '<link href="https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&display=swap" rel="stylesheet" />',
      "<style>",
      "@page { size: landscape; margin: 10mm; }",
      `body { margin:0; padding:24px; background:#e5e7eb; font-family:Georgia,serif; display:flex; flex-direction:column; align-items:center; }`,
      `.sheet { width:1040px; max-width:100%; background:${pal.bg}; border:8px solid ${pal.outer}; padding:14px; box-sizing:border-box; }`,
      `.inner { border:2px solid ${pal.inner}; padding:38px 46px; text-align:center; color:${pal.ink}; }`,
      ".btn { margin-bottom:16px; padding:10px 22px; background:#16113D; color:#fff; border:none; border-radius:999px; font-weight:600; cursor:pointer; }",
      "@media print { body { background:#fff; padding:0; } .btn { display:none; } }",
      "</style></head><body>",
      '<button class="btn" onclick="window.print()">Print / Save as PDF</button>',
      '<div class="sheet"><div class="inner">',
      logoTag,
      `<div style="font-family:'Amiri',serif;font-size:30px;color:${pal.accent};margin-bottom:6px;">تَيْسِيرُ مُلْحَةِ الْإِعْرَابِ ❖ شَهَادَةُ الْحِفْظِ</div>`,
      `<div style="font-size:13px;letter-spacing:2px;text-transform:uppercase;font-weight:700;margin-bottom:12px;">${cfg.institution}</div>`,
      `<h1 style="font-size:36px;margin:0 0 8px;">${cfg.certTitle}</h1>`,
      `<p style="font-style:italic;color:${pal.body};margin:0 0 14px;">This certifies with honor that</p>`,
      `<div style="font-size:44px;font-weight:700;border-bottom:2px solid ${pal.accent};display:inline-block;padding:0 28px 6px;margin-bottom:16px;">${studentDisplay}</div>`,
      `<p style="color:${pal.body};font-size:17px;margin:0 0 10px;">has diligently studied and memorised <strong>Mulhat al-I'rab Made Easy (2nd Edition)</strong></p>`,
      `<div style="display:inline-block;padding:8px 20px;border-radius:999px;background:${pal.badgeBg};color:${pal.accent};font-weight:700;font-size:15px;margin-bottom:14px;">${displayRank} &bull; ${displayScope} &bull; ${xp} XP</div>`,
      `<p style="font-style:italic;color:${pal.body};font-size:14px;margin:0 0 28px;">${cfg.dedication}</p>`,
      '<div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:20px;text-align:left;">',
      `<div><div style="font-weight:700;font-size:14px;">Date: ${cfg.issueDate}</div><div style="font-size:12px;color:${pal.body};">Serial: ${cfg.serialNo}</div></div>`,
      `<div style="text-align:center;min-width:240px;">${sigTag}<div style="border-top:2px solid ${pal.accent};padding-top:6px;font-weight:700;font-size:15px;">${cfg.instructorName}</div><div style="font-size:12px;color:${pal.body};">${cfg.instructorRole}</div></div>`,
      "</div></div></div></body></html>",
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `mulhat-hifz-certificate-${studentDisplay.toLowerCase().replace(/\s+/g, "-")}.html`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg("Printable HTML downloaded.");
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4"
      style={{ background: "rgba(10, 12, 24, 0.72)" }}
    >
      <div
        className="w-full max-w-6xl max-h-[94vh] rounded-2xl flex flex-col overflow-hidden shadow-2xl"
        style={{ background: t.surface, border: `1px solid ${t.border}`, color: t.text }}
      >
        {/* Modal Header */}
        <div
          className="no-print flex items-center justify-between px-4 py-3"
          style={{ borderBottom: `1px solid ${t.border}`, background: t.sidebarBg }}
        >
          <div className="flex items-center gap-2">
            <Award size={18} color={t.accent} />
            <h2 className="font-bold text-sm sm:text-base" style={{ color: t.ink }}>
              Customisable Hifz Certificate Studio
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex lg:hidden rounded-lg p-0.5" style={{ background: t.surfaceAlt }}>
              <button
                onClick={() => setMobileTab("edit")}
                className="px-3 py-1 rounded-md text-xs font-semibold"
                style={{
                  background: mobileTab === "edit" ? t.surface : "transparent",
                  color: mobileTab === "edit" ? t.ink : t.muted,
                }}
              >
                Edit
              </button>
              <button
                onClick={() => setMobileTab("preview")}
                className="px-3 py-1 rounded-md text-xs font-semibold"
                style={{
                  background: mobileTab === "preview" ? t.surface : "transparent",
                  color: mobileTab === "preview" ? t.ink : t.muted,
                }}
              >
                Preview
              </button>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg"
              style={{ background: t.surfaceAlt, color: t.ink }}
              aria-label="Close"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Left Editor Panel */}
          <div
            className={`no-print lg:col-span-5 p-4 space-y-3 overflow-y-auto ${
              mobileTab === "edit" ? "block" : "hidden lg:block"
            }`}
            style={{ borderRight: `1px solid ${t.border}`, background: t.bg }}
          >
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: t.ink }}>
                Student Name
              </label>
              <input
                value={cfg.studentName}
                onChange={(e) => update("studentName", e.target.value)}
                placeholder="e.g., Muhammad Muhsin"
                className="w-full px-3 py-2 rounded-lg text-sm font-medium"
                style={{ background: t.surface, color: t.ink, border: `1px solid ${t.border}` }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: t.ink }}>
                  Certificate Title
                </label>
                <input
                  value={cfg.certTitle}
                  onChange={(e) => update("certTitle", e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg text-xs font-medium"
                  style={{ background: t.surface, color: t.ink, border: `1px solid ${t.border}` }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: t.ink }}>
                  Institution / Circle
                </label>
                <input
                  value={cfg.institution}
                  onChange={(e) => update("institution", e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg text-xs font-medium"
                  style={{ background: t.surface, color: t.ink, border: `1px solid ${t.border}` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: t.ink }}>
                  Instructor Name
                </label>
                <input
                  value={cfg.instructorName}
                  onChange={(e) => update("instructorName", e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg text-xs font-medium"
                  style={{ background: t.surface, color: t.ink, border: `1px solid ${t.border}` }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: t.ink }}>
                  Instructor Title / Role
                </label>
                <input
                  value={cfg.instructorRole}
                  onChange={(e) => update("instructorRole", e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg text-xs font-medium"
                  style={{ background: t.surface, color: t.ink, border: `1px solid ${t.border}` }}
                />
              </div>
            </div>

            {/* Instructor Soft Signature Section */}
            <div
              className="p-3 rounded-xl space-y-2.5"
              style={{ background: t.surface, border: `1px solid ${t.border}` }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold" style={{ color: t.ink }}>
                  Instructor Soft Signature
                </span>
                <div className="flex items-center gap-1.5">
                  <label
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1"
                    style={{ background: t.accentSoft, color: t.accent }}
                  >
                    <Upload size={12} />
                    Upload
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/svg+xml"
                      className="hidden"
                      onChange={handleSigUpload}
                    />
                  </label>
                  <button
                    onClick={() => setDrawOpen((v) => !v)}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold flex items-center gap-1"
                    style={{ background: t.surfaceAlt, color: t.ink }}
                  >
                    <PenTool size={12} />
                    {drawOpen ? "Close Pad" : "Draw"}
                  </button>
                  {cfg.sigData && (
                    <button
                      onClick={() => update("sigData", "")}
                      className="p-1 rounded-lg"
                      style={{ background: t.dangerSoft, color: t.danger }}
                      title="Remove signature"
                    >
                      <Trash2 size={13} />
                    </button>
                  )}
                </div>
              </div>

              {drawOpen && (
                <div className="space-y-2">
                  <canvas
                    ref={drawCanvasRef}
                    width={460}
                    height={140}
                    onMouseDown={startDraw}
                    onMouseMove={moveDraw}
                    onMouseUp={endDraw}
                    onMouseLeave={endDraw}
                    onTouchStart={startDraw}
                    onTouchMove={moveDraw}
                    onTouchEnd={endDraw}
                    className="w-full rounded-lg touch-none cursor-crosshair"
                    style={{ background: "#FFFFFF", border: `1px dashed ${t.accent}` }}
                  />
                  <div className="flex items-center justify-between">
                    <button
                      onClick={clearPad}
                      className="text-xs font-semibold px-2.5 py-1 rounded-lg"
                      style={{ background: t.surfaceAlt, color: t.ink }}
                    >
                      Clear Pad
                    </button>
                    <button
                      onClick={saveDrawnSig}
                      className="text-xs font-semibold px-3 py-1 rounded-lg text-white"
                      style={{ background: t.accent }}
                    >
                      Apply Drawn Signature
                    </button>
                  </div>
                </div>
              )}

              {cfg.sigData && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <label className="flex items-center gap-1.5 font-medium" style={{ color: t.text }}>
                      <input
                        type="checkbox"
                        checked={cfg.blendSigBg}
                        onChange={(e) => update("blendSigBg", e.target.checked)}
                      />
                      Blend white paper background
                    </label>
                    <span style={{ color: t.muted }}>{cfg.sigHeight}px</span>
                  </div>
                  <input
                    type="range"
                    min={32}
                    max={84}
                    value={cfg.sigHeight}
                    onChange={(e) => update("sigHeight", Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              )}
            </div>

            {/* Institution Logo Upload */}
            <div
              className="p-3 rounded-xl flex items-center justify-between"
              style={{ background: t.surface, border: `1px solid ${t.border}` }}
            >
              <div>
                <div className="text-xs font-bold" style={{ color: t.ink }}>
                  Institution Logo / Seal
                </div>
                <div className="text-[11px]" style={{ color: t.muted }}>
                  PNG, JPG, or SVG crest
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <label
                  className="px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1"
                  style={{ background: t.accentSoft, color: t.accent }}
                >
                  <Upload size={12} />
                  Upload Logo
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/svg+xml"
                    className="hidden"
                    onChange={handleLogoUpload}
                  />
                </label>
                {cfg.logoData && (
                  <button
                    onClick={() => update("logoData", "")}
                    className="p-1 rounded-lg"
                    style={{ background: t.dangerSoft, color: t.danger }}
                    title="Remove logo"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Certificate Palette Picker */}
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: t.ink }}>
                Certificate Palette
              </label>
              <div className="grid grid-cols-2 gap-2">
                {Object.values(CERT_PALETTES).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => update("paletteId", p.id)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2"
                    style={{
                      background: cfg.paletteId === p.id ? t.accentSoft : t.surface,
                      color: cfg.paletteId === p.id ? t.accent : t.ink,
                      border: `1px solid ${cfg.paletteId === p.id ? t.accent : t.border}`,
                    }}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full inline-block"
                      style={{ background: p.outer, border: `1px solid ${p.inner}` }}
                    />
                    {p.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Distinction & Scope */}
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold" style={{ color: t.ink }}>
                    Distinction
                  </label>
                  <button
                    onClick={() => update("rankMode", cfg.rankMode === "auto" ? "custom" : "auto")}
                    className="text-[11px] font-semibold underline"
                    style={{ color: t.accent }}
                  >
                    {cfg.rankMode === "auto" ? "Custom" : "Auto"}
                  </button>
                </div>
                <input
                  disabled={cfg.rankMode === "auto"}
                  value={cfg.rankMode === "auto" ? autoRank : cfg.customRank}
                  onChange={(e) => update("customRank", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs"
                  style={{
                    background: t.surface,
                    color: t.ink,
                    border: `1px solid ${t.border}`,
                    opacity: cfg.rankMode === "auto" ? 0.75 : 1,
                  }}
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold" style={{ color: t.ink }}>
                    Issue Date
                  </label>
                </div>
                <input
                  type="date"
                  value={cfg.issueDate}
                  onChange={(e) => update("issueDate", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs"
                  style={{ background: t.surface, color: t.ink, border: `1px solid ${t.border}` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold" style={{ color: t.ink }}>
                    Scope
                  </label>
                  <button
                    onClick={() => update("scopeMode", cfg.scopeMode === "auto" ? "custom" : "auto")}
                    className="text-[11px] font-semibold underline"
                    style={{ color: t.accent }}
                  >
                    {cfg.scopeMode === "auto" ? "Custom" : "Auto"}
                  </button>
                </div>
                <input
                  disabled={cfg.scopeMode === "auto"}
                  value={cfg.scopeMode === "auto" ? autoScope : cfg.customScope}
                  onChange={(e) => update("customScope", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs"
                  style={{
                    background: t.surface,
                    color: t.ink,
                    border: `1px solid ${t.border}`,
                    opacity: cfg.scopeMode === "auto" ? 0.75 : 1,
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1" style={{ color: t.ink }}>
                  Serial No.
                </label>
                <input
                  value={cfg.serialNo}
                  onChange={(e) => update("serialNo", e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-mono"
                  style={{ background: t.surface, color: t.ink, border: `1px solid ${t.border}` }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: t.ink }}>
                Dedication / Prayer
              </label>
              <textarea
                rows={2}
                value={cfg.dedication}
                onChange={(e) => update("dedication", e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs"
                style={{ background: t.surface, color: t.ink, border: `1px solid ${t.border}` }}
              />
            </div>

            <button
              onClick={() => setCfg({ ...DEFAULT_CONFIG })}
              className="w-full py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5"
              style={{ background: t.surfaceAlt, color: t.ink }}
            >
              <RotateCcw size={13} />
              Reset Studio Defaults
            </button>
          </div>

          {/* Right Live Preview Panel */}
          <div
            className={`lg:col-span-7 p-4 sm:p-6 flex flex-col justify-between ${
              mobileTab === "preview" ? "flex" : "hidden lg:flex"
            }`}
            style={{ background: t.surfaceAlt }}
          >
            {/* Printable Sheet */}
            <div
              id="hifz-certificate-sheet"
              className="rounded-xl p-3 shadow-lg"
              style={{
                background: pal.bg,
                border: `6px solid ${pal.outer}`,
                color: pal.ink,
                fontFamily: "Georgia, serif",
              }}
            >
              <div
                className="rounded-lg px-5 py-6 sm:px-8 sm:py-8 text-center"
                style={{ border: `2px solid ${pal.inner}` }}
              >
                {cfg.logoData && (
                  <img
                    src={cfg.logoData}
                    alt="Institution Logo"
                    className="h-14 mx-auto mb-2 object-contain"
                  />
                )}

                <div
                  dir="rtl"
                  style={{ fontFamily: ARABIC_FONT, color: pal.accent }}
                  className="text-xl sm:text-2xl font-bold mb-1"
                >
                  تَيْسِيرُ مُلْحَةِ الْإِعْرَابِ ❖ شَهَادَةُ الْحِفْظِ
                </div>

                <div className="text-[11px] font-bold tracking-[0.18em] uppercase mb-3">
                  {cfg.institution}
                </div>

                <h3 className="text-2xl sm:text-3xl font-bold mb-1.5">{cfg.certTitle}</h3>
                <p className="italic text-xs sm:text-sm mb-3" style={{ color: pal.body }}>
                  This certifies with honor that
                </p>

                <div
                  className="inline-block text-2xl sm:text-4xl font-bold px-6 pb-1.5 mb-3"
                  style={{ borderBottom: `2px solid ${pal.accent}` }}
                >
                  {studentDisplay}
                </div>

                <p className="text-xs sm:text-sm mb-3" style={{ color: pal.body }}>
                  has diligently studied and memorised{" "}
                  <strong>Mulhat al-I&apos;rab Made Easy (2nd Edition)</strong>
                </p>

                <div
                  className="inline-block px-4 py-1.5 rounded-full text-xs sm:text-sm font-bold mb-4"
                  style={{ background: pal.badgeBg, color: pal.accent }}
                >
                  {displayRank} &bull; {displayScope} &bull; {xp} XP
                </div>

                <p className="italic text-xs max-w-lg mx-auto mb-6" style={{ color: pal.body }}>
                  {cfg.dedication}
                </p>

                <div className="flex flex-col sm:flex-row items-center sm:items-end justify-between gap-4 pt-2">
                  <div className="text-center sm:text-left">
                    <div className="text-xs font-bold">Date: {cfg.issueDate}</div>
                    <div className="text-[11px] font-mono" style={{ color: pal.body }}>
                      Serial: {cfg.serialNo}
                    </div>
                  </div>

                  <div className="text-center min-w-[200px]">
                    {cfg.sigData ? (
                      <img
                        src={cfg.sigData}
                        alt="Instructor Signature"
                        style={{
                          height: `${cfg.sigHeight}px`,
                          mixBlendMode: cfg.blendSigBg ? "multiply" : "normal",
                        }}
                        className="mx-auto mb-1 object-contain"
                      />
                    ) : (
                      <div className="h-10" />
                    )}
                    <div
                      className="pt-1 text-xs sm:text-sm font-bold"
                      style={{ borderTop: `1.5px solid ${pal.accent}` }}
                    >
                      {cfg.instructorName}
                    </div>
                    <div className="text-[11px]" style={{ color: pal.body }}>
                      {cfg.instructorRole}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="no-print mt-4 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  onClick={handlePrint}
                  className="py-2.5 px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5"
                  style={{ background: t.ink }}
                >
                  <Printer size={15} />
                  Print / Save PDF
                </button>
                <button
                  onClick={handleExportPng}
                  className="py-2.5 px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1.5"
                  style={{ background: t.accent }}
                >
                  <ImageIcon size={15} />
                  Save High-Res PNG
                </button>
                <button
                  onClick={handleExportHtml}
                  className="py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5"
                  style={{
                    background: t.surface,
                    color: t.ink,
                    border: `1px solid ${t.border}`,
                  }}
                >
                  <FileText size={15} />
                  Download HTML
                </button>
              </div>
              {statusMsg && (
                <div className="text-center text-xs font-semibold" style={{ color: t.success }}>
                  {statusMsg}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}