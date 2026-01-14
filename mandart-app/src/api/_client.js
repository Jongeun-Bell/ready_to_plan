// src/api/_client.js
const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000";
const LS_TOKEN = "rtp_token";

function getToken() {
  return localStorage.getItem(LS_TOKEN) || "";
}

export async function request(path, { method = "GET", body } = {}) {
  const token = getToken();

  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || "Request failed");
  return data;
}
