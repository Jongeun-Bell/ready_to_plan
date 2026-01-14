// src/pages/SignupPage.jsx
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function SignupPage() {
  const { signup } = useAuth();
  const nav = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");

  const onSubmit = async (e) => {
    e.preventDefault();
    setErr("");

    try {
      const { email: savedEmail } = await signup({ name, email, password });

      // ✅ 가입 성공하면 인증 페이지로 이동
      nav("/verify", { state: { email: savedEmail } });
    } catch (error) {
      setErr(error.message || "Fail to sign up");
    }
  };

  return (
    <main className="page">
      <div className="panel">
        <h2 className="panel-title">Sign up</h2>

        <form onSubmit={onSubmit} className="form">
          <label className="label">
            Name
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>

          <label className="label">
            Email
            <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>

          <label className="label">
            Password (min 8 chars)
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>

          {err && <div className="error">{err}</div>}

          <button className="btn primary" type="submit">
            Create account
          </button>
        </form>
      </div>
    </main>
  );
}
