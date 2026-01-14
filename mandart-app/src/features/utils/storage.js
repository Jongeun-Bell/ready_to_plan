// 파일: src/utils/storage.js
export function getScopeFromUser(user) {
  if (!user) return "guest";
  return user.id || user.email || user.name || "user";
}

export function scopedKey(scope, key) {
  return `readyToPlan:${scope}:${key}`;
}

export function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function saveJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}
