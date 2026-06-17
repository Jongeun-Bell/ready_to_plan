// src/context/AuthContext.jsx
import React, { createContext, useContext, useMemo, useState } from "react";
import { request } from "../api/_client"; // ✅ 공용 클라이언트로 통일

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

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readJson(LS_USER));
  const [token, setToken] = useState(() => readToken());

  // ✅ 기존 로직 유지
  const isLoggedIn = !!user && !!token;

  // -----------------------------
  // 회원가입
  // -----------------------------
  const signup = async ({ name, email, password }) => {
    const trimmedName = (name || "").trim();
    const trimmedEmail = (email || "").trim().toLowerCase();

    // ✅ 네 signup의 if 절(검증) 유지하는 게 맞음
    if (!trimmedName) throw new Error("Enter your name.");
    if (!trimmedEmail) throw new Error("Enter your email address.");
    if (!password) throw new Error("Enter your password.");
    if (password.length < 8) throw new Error("Password must be at least 8 characters.");

    // 필요하면 더 추가 가능 (예: 공백 금지, 너무 긴 패스워드 등)
    // if (password.includes(" ")) throw new Error("Password cannot include spaces.");

    await request("/auth/signup", {
      method: "POST",
      body: { name: trimmedName, email: trimmedEmail, password },
    });

    return { email: trimmedEmail };
  };

  // -----------------------------
  // 이메일 인증 코드 확인
  // -----------------------------
  const verifyEmailCode = async ({ email, code }) => {
    const trimmedEmail = (email || "").trim().toLowerCase();
    const trimmedCode = (code || "").trim();

    if (!trimmedEmail) throw new Error("Enter your email address.");
    if (!/^\d{6}$/.test(trimmedCode)) throw new Error("Enter a 6-digit code.");

    const data = await request("/auth/verify-code", {
      method: "POST",
      body: { email: trimmedEmail, code: trimmedCode },
    });

    // ✅ 백엔드 응답 필드명이 다를 수 있어서 안전하게 흡수 (네 방식 유지)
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

  // -----------------------------
  // 인증 코드 재전송
  // -----------------------------
  const resendVerificationCode = async ({ email }) => {
    const trimmedEmail = (email || "").trim().toLowerCase();
    if (!trimmedEmail) throw new Error("Enter your email address.");

    await request("/auth/resend-code", {
      method: "POST",
      body: { email: trimmedEmail },
    });

    return true;
  };

  // -----------------------------
  // 로그인
  // -----------------------------
  const login = async ({ email, password }) => {
    const trimmedEmail = (email || "").trim().toLowerCase();
    if (!trimmedEmail) throw new Error("Enter your email address.");
    if (!password) throw new Error("Enter your password.");

    const data = await request("/auth/login", {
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

  // -----------------------------
  // 로그아웃
  // -----------------------------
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
