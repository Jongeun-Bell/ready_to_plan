// src/pages/VerifyEmailPage.jsx
import React, { useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function VerifyEmailPage() {
  const { verifyEmailCode, resendVerificationCode } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();

  const presetEmail = useMemo(() => loc.state?.email || "", [loc.state]);
  const [email, setEmail] = useState(presetEmail);
  const [code, setCode] = useState("");

  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const onVerify = async (e) => {
    e.preventDefault();
    setErr("");
    setMsg("");
    setLoading(true);

    try {
      await verifyEmailCode({ email, code });
      nav("/"); // ✅ 인증 성공 -> 로그인 처리됨 -> 홈
    } catch (e2) {
      setErr(e2.message || "Verification failed");
    } finally {
      setLoading(false);
    }
  };

  const onResend = async () => {
    setErr("");
    setMsg("");
    setLoading(true);

    try {
      await resendVerificationCode({ email });
      setMsg("Verification code resent. Check your email. (Dev: check backend console)");
    } catch (e2) {
      setErr(e2.message || "Failed to resend code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="page">
      <div className="panel" style={{ maxWidth: 520, margin: "0 auto" }}>
        <h2 className="panel-title">Verify your email</h2>
        <p className="muted" style={{ marginTop: 6 }}>
          Enter the 6-digit code. (Expires in 5 minutes)
        </p>

        <form className="form" onSubmit={onVerify}>
          <label className="label">
            Email
            <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>

          <label className="label">
            6-digit code
            <input
              className="input"
              value={code}
              inputMode="numeric"
              maxLength={6}
              onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ""))}
              placeholder="123456"
            />
          </label>

          {err && <div className="error">{err}</div>}
          {msg && <div className="success">{msg}</div>}

          <div style={{ display: "flex", gap: 10, marginTop: 10 }}>
            <button className="btn primary" type="submit" disabled={loading}>
              Verify
            </button>
            <button className="btn" type="button" onClick={onResend} disabled={loading}>
              Resend code
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}
