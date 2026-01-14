// 파일: src/components/ThemeToggle.jsx
import React from "react";
import { useTheme } from "../context/ThemeContext.jsx";

export default function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  // "현재 상태"가 아니라 "전환될 상태"를 보여줌
  const nextLabel = isDark ? "Light" : "Dark";
  const nextIcon = isDark ? "☀" : "☾";
  const iconClass = isDark ? "sun" : "moon"; // 애니메이션은 아이콘 기준으로 유지

  return (
    <button className="nav-pill" onClick={toggleTheme} aria-label={`Switch to ${nextLabel} mode`}>
      <span className={iconClass} aria-hidden="true">
        {nextIcon}
      </span>
      <span>{nextLabel}</span>
    </button>
  );
}
