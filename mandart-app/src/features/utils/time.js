// src/features/utils/time.js
export function formatSaved30m(lastSavedAt) {
  if (!lastSavedAt) return "";
  const diffMs = Date.now() - lastSavedAt;
  const minutes = Math.floor(diffMs / 60000);

  if (minutes < 1) return "Saved just now";
  if (minutes < 30) return "Saved < 30m ago";
  if (minutes < 60) return "Saved < 1h ago";

  const hours = Math.floor(minutes / 60);
  return `Saved ${hours}h ago`;
}
