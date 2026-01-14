// src/context/AuthContext.jsx
import React, { createContext, useContext, useMemo, useState } from "react";

const AuthContext = createContext(null);

const LS_USER = "rtp_user";
const LS_TOKEN = "rtp_token";

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
function readToken() {
  return localStorage.getItem(LS_TOKEN) || "";
}

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:8000";

async function api(path, { method = "GET", body, token } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (token) headers["Authorization"] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.detail || data?.message || "Request failed");
  return data;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readJson(LS_USER));
  const [token, setToken] = useState(() => readToken());
  const isLoggedIn = !!user && !!token;

  const signup = async ({ name, email, password }) => {
    const trimmedName = (name || "").trim();
    const trimmedEmail = (email || "").trim().toLowerCase();

    if (!trimmedName) throw new Error("Enter your name.");
    if (!trimmedEmail) throw new Error("Enter your email address.");
    if (!password || password.length < 8) throw new Error("Password must be at least 8 characters.");

    await api("/auth/signup", {
      method: "POST",
      body: { name: trimmedName, email: trimmedEmail, password },
    });

    return { email: trimmedEmail };
  };

  const verifyEmailCode = async ({ email, code }) => {
    const trimmedEmail = (email || "").trim().toLowerCase();
    const trimmedCode = (code || "").trim();

    if (!trimmedEmail) throw new Error("Enter your email address.");
    if (!/^\d{6}$/.test(trimmedCode)) throw new Error("Enter a 6-digit code.");

    const data = await api("/auth/verify-code", {
      method: "POST",
      body: { email: trimmedEmail, code: trimmedCode },
    });

    // ✅ 백엔드 응답 필드명이 다를 수 있어서 안전하게 흡수
    const nextUser = data.user;
    const nextToken = data.access_token || data.token || data.accessToken || "";

    if (!nextUser) throw new Error("Login user missing in response.");
    if (!nextToken) throw new Error("Access token missing in response.");

    localStorage.setItem(LS_USER, JSON.stringify(nextUser));
    localStorage.setItem(LS_TOKEN, nextToken);
    setUser(nextUser);
    setToken(nextToken);

    return nextUser;
  };

  const resendVerificationCode = async ({ email }) => {
    const trimmedEmail = (email || "").trim().toLowerCase();
    if (!trimmedEmail) throw new Error("Enter your email address.");

    await api("/auth/resend-code", {
      method: "POST",
      body: { email: trimmedEmail },
    });

    return true;
  };

  const login = async ({ email, password }) => {
    const trimmedEmail = (email || "").trim().toLowerCase();
    if (!trimmedEmail) throw new Error("Enter your email address.");
    if (!password) throw new Error("Enter your password.");

    const data = await api("/auth/login", {
      method: "POST",
      body: { email: trimmedEmail, password },
    });

    const nextUser = data.user;
    const nextToken = data.access_token || data.token || data.accessToken || "";

    if (!nextUser) throw new Error("Login user missing in response.");
    if (!nextToken) throw new Error("Access token missing in response.");

    localStorage.setItem(LS_USER, JSON.stringify(nextUser));
    localStorage.setItem(LS_TOKEN, nextToken);
    setUser(nextUser);
    setToken(nextToken);

    return nextUser;
  };

  const logout = () => {
    localStorage.removeItem(LS_USER);
    localStorage.removeItem(LS_TOKEN);
    setUser(null);
    setToken("");
  };

  const value = useMemo(
    () => ({
      user,
      token,
      isLoggedIn,
      signup,
      login,
      logout,
      verifyEmailCode,
      resendVerificationCode,
    }),
    [user, token, isLoggedIn]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
