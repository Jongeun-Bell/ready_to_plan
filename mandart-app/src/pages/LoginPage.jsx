// 파일: src/pages/LoginPage.jsx
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function LoginPage() {
  const { login } = useAuth();
  const nav = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");

  const onSubmit = (e) => {
    e.preventDefault();
    setErr("");
    try {
      login({ email, password });
      nav("/");
    } catch (error) {
      setErr(error.message || "Fail to log in");
    }
  };

  return (
    <main className="page">
      <div className="panel">
        <h2 className="panel-title">Log in</h2>

        <form onSubmit={onSubmit} className="form">
          <label className="label">
            Email
            <input className="input" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>

          <label className="label">
            Password
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>

          {err && <div className="error">{err}</div>}

          <button className="btn primary" type="submit">
            Log in
          </button>
        </form>
      </div>
    </main>
  );
}
