import { useState } from "react";
import {
  PRICE_NGN,
  PAYSTACK_PUBLIC_KEY,
  SUPPORT_WHATSAPP,
  getDeviceId,
  unlockWithPaystackReference,
  unlockWithActivationKey,
} from "../utils/license";

export default function LicenseModal({ isOpen, onClose, onUnlocked }) {
  const [tab, setTab] = useState("paystack");
  const [email, setEmail] = useState("");
  const [activationKey, setActivationKey] = useState("");
  const [status, setStatus] = useState("");
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const deviceId = getDeviceId();

  const handlePaystack = (e) => {
    e.preventDefault();
    setStatus("");

    if (!email.trim() || !email.includes("@")) {
      setStatus("Please enter a valid email address for your receipt.");
      return;
    }
    if (!window.PaystackPop) {
      setStatus("Internet connection required for Paystack checkout. Or switch to 'Activation Key' to unlock offline.");
      return;
    }

    const handler = window.PaystackPop.setup({
      key: PAYSTACK_PUBLIC_KEY,
      email: email.trim(),
      amount: PRICE_NGN * 100, // kobo
      currency: "NGN",
      ref: `MULHAT-${deviceId}-${Date.now()}`,
      metadata: {
        custom_fields: [
          { display_name: "Device ID", variable_name: "device_id", value: deviceId },
          { display_name: "Edition", variable_name: "edition", value: "Mulhat al-Irab 2nd Ed Full" },
        ],
      },
      callback: (response) => {
        unlockWithPaystackReference(response.reference, email.trim());
        onUnlocked();
        onClose();
      },
      onClose: () => {
        setStatus("Payment window closed before completion.");
      },
    });

    handler.openIframe();
  };

  const handleKeySubmit = (e) => {
    e.preventDefault();
    if (unlockWithActivationKey(activationKey)) {
      setStatus("");
      onUnlocked();
      onClose();
    } else {
      setStatus("Invalid activation key for this Device ID. Please double-check and try again.");
    }
  };

  const copyDeviceId = () => {
    navigator.clipboard?.writeText(deviceId);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div style={styles.backdrop}>
      <div style={styles.card}>
        <div style={styles.header}>
          <h2 style={{ margin: 0, fontSize: "1.2rem" }}>Unlock Full Edition (380 Verses)</h2>
          <button onClick={onClose} style={styles.closeBtn} aria-label="Close">✕</button>
        </div>

        <p style={styles.sub}>
          Unlock all <strong>58 Chapters + Epilogue</strong>, offline <em>'Arudh</em> audio recitation,
          Study Guides, Brain Teasers, and Completion Certificate — one-time fee of{" "}
          <strong>₦{PRICE_NGN.toLocaleString()}</strong>.
        </p>

        <div style={styles.tabs}>
          <button
            type="button"
            onClick={() => { setTab("paystack"); setStatus(""); }}
            style={tab === "paystack" ? styles.tabActive : styles.tab}
          >
            Pay with Paystack
          </button>
          <button
            type="button"
            onClick={() => { setTab("key"); setStatus(""); }}
            style={tab === "key" ? styles.tabActive : styles.tab}
          >
            Enter Activation Key
          </button>
        </div>

        {tab === "paystack" ? (
          <form onSubmit={handlePaystack} style={styles.form}>
            <label style={styles.label}>Email Address (for receipt)</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@example.com"
              style={styles.input}
              required
            />
            <button type="submit" style={styles.primaryBtn}>
              Pay ₦{PRICE_NGN.toLocaleString()} &amp; Unlock Instantly
            </button>
          </form>
        ) : (
          <form onSubmit={handleKeySubmit} style={styles.form}>
            <div style={styles.deviceBox}>
              <div>
                <div style={{ fontSize: "0.75rem", opacity: 0.75 }}>Your Device ID</div>
                <strong style={{ fontSize: "1.05rem", letterSpacing: "1px" }}>{deviceId}</strong>
              </div>
              <button type="button" onClick={copyDeviceId} style={styles.copyBtn}>
                {copied ? "Copied!" : "Copy ID"}
              </button>
            </div>
            <p style={{ fontSize: "0.82rem", margin: "0 0 8px", opacity: 0.85 }}>
              Paid via transfer or print-book bundle? Send your Device ID to{" "}
              <strong>{SUPPORT_WHATSAPP}</strong> to receive your offline key.
            </p>
            <label style={styles.label}>Activation Key</label>
            <input
              type="text"
              value={activationKey}
              onChange={(e) => setActivationKey(e.target.value)}
              placeholder="XXXX-XXXX-XXXX"
              style={{ ...styles.input, textTransform: "uppercase", letterSpacing: "1px" }}
              required
            />
            <button type="submit" style={styles.primaryBtn}>
              Activate Full Edition Offline
            </button>
          </form>
        )}

        {status && <p style={styles.error}>{status}</p>}
      </div>
    </div>
  );
}

const styles = {
  backdrop: {
    position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)",
    display: "flex", alignItems: "center", justifyContent: "center", zIndex: 9999, padding: 16,
  },
  card: {
    width: "100%", maxWidth: 440, background: "#fff", color: "#1a202c",
    borderRadius: 14, padding: 24, boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
  },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 },
  closeBtn: { border: "none", background: "transparent", fontSize: "1.1rem", cursor: "pointer" },
  sub: { fontSize: "0.9rem", lineHeight: 1.5, marginBottom: 16 },
  tabs: { display: "flex", gap: 8, marginBottom: 16 },
  tab: {
    flex: 1, padding: "9px 12px", borderRadius: 8, border: "1px solid #cbd5e1",
    background: "#f8fafc", cursor: "pointer", fontWeight: 600,
  },
  tabActive: {
    flex: 1, padding: "9px 12px", borderRadius: 8, border: "1px solid #0b5d42",
    background: "#0b5d42", color: "#fff", cursor: "pointer", fontWeight: 600,
  },
  form: { display: "flex", flexDirection: "column", gap: 10 },
  label: { fontSize: "0.85rem", fontWeight: 700 },
  input: {
    padding: "10px 12px", borderRadius: 8, border: "1px solid #94a3b8",
    fontSize: "0.95rem", outline: "none",
  },
  primaryBtn: {
    marginTop: 6, padding: "11px 14px", borderRadius: 8, border: "none",
    background: "#0b5d42", color: "#fff", fontWeight: 700, fontSize: "0.95rem", cursor: "pointer",
  },
  deviceBox: {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    padding: "10px 12px", borderRadius: 8, background: "#f1f5f9", border: "1px solid #cbd5e1",
  },
  copyBtn: {
    padding: "6px 10px", borderRadius: 6, border: "1px solid #0b5d42",
    background: "#fff", color: "#0b5d42", fontWeight: 600, cursor: "pointer",
  },
  error: { marginTop: 12, color: "#b91c1c", fontSize: "0.85rem", fontWeight: 600 },
};