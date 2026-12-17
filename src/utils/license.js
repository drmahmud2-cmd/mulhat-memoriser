// Free preview limit: Prologue (1-5) + Chapters 1-5 (6-21) = first 21 verses free
export const FREE_VERSE_LIMIT = 21;
export const PRICE_NGN = 2500;
export const PAYSTACK_PUBLIC_KEY = "pk_live_70b1eb571e09c23573467f818859a78e532316a5";
export const SUPPORT_WHATSAPP = "+234 803 634 7603";

// Keep this exact same string in generate_license_key.py (do not share publicly)
const SECRET_SALT = "MULHAT-2ND-ED-2026-ALMAHMUDIYYA";
const DEVICE_ID_KEY = "mulhat_device_id_v1";
const LICENSE_KEY = "mulhat_full_license_v1";

function fnv1a32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    const rand = Math.floor(Math.random() * 0xffffff)
      .toString(16)
      .toUpperCase()
      .padStart(6, "0");
    id = `MLH-${rand}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export function computeExpectedKey(deviceId) {
  const cleanId = deviceId.trim().toUpperCase();
  const h1 = fnv1a32(`${SECRET_SALT}:${cleanId}:1`).toString(16).toUpperCase().padStart(8, "0");
  const h2 = fnv1a32(`${SECRET_SALT}:${cleanId}:2`).toString(16).toUpperCase().padStart(8, "0");
  return `${h1.slice(0, 4)}-${h1.slice(4, 8)}-${h2.slice(0, 4)}`;
}

export function isFullEditionUnlocked() {
  try {
    const saved = JSON.parse(localStorage.getItem(LICENSE_KEY) || "null");
    if (!saved) return false;
    if (saved.method === "paystack" && saved.reference) return true;
    if (saved.method === "key" && saved.key === computeExpectedKey(getDeviceId())) return true;
    return false;
  } catch {
    return false;
  }
}

export function isVerseLocked(verseNum) {
  return Number(verseNum) > FREE_VERSE_LIMIT && !isFullEditionUnlocked();
}

export function unlockWithPaystackReference(reference, email) {
  localStorage.setItem(
    LICENSE_KEY,
    JSON.stringify({
      method: "paystack",
      reference,
      email,
      unlockedAt: new Date().toISOString(),
    })
  );
}

export function unlockWithActivationKey(inputKey) {
  const normalized = inputKey.trim().toUpperCase();
  const expected = computeExpectedKey(getDeviceId());
  if (normalized === expected) {
    localStorage.setItem(
      LICENSE_KEY,
      JSON.stringify({
        method: "key",
        key: normalized,
        unlockedAt: new Date().toISOString(),
      })
    );
    return true;
  }
  return false;
}