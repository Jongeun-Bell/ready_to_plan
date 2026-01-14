import React, { useEffect, useMemo, useState } from "react";

/**
 * TypewriterText
 * - text: 출력할 문장
 * - speed: 타이핑 속도(ms)
 */
export default function TypewriterText({ text, speed = 38, className = "" }) {
  const safeText = useMemo(() => (text ?? ""), [text]);
  const [typed, setTyped] = useState("");

  // text가 바뀌면(로그인/유저 변경) 다시 타이핑
  useEffect(() => {
    setTyped("");
  }, [safeText]);

  useEffect(() => {
    if (!safeText) return;
    if (typed === safeText) return;

    const t = setTimeout(() => {
      setTyped(safeText.slice(0, typed.length + 1));
    }, speed);

    return () => clearTimeout(t);
  }, [typed, safeText, speed]);

  const finished = typed === safeText;

  return (
    <span className={`type-inline ${className}`}>
      <span className="typed">{typed}</span>
      <span className={`caret ${finished ? "hide" : ""}`} />
    </span>
  );
}
