// mandart-app/src/features/mandalart/MandalartGrid.jsx

import React, { useMemo, useEffect, useState } from "react";

/**
 * MandalartGrid (Stable Theme + SVG multiline text)
 * - 기존 cut() 때문에 텍스트가 "아예 잘려서" 2줄/긴문장 표시가 불가능했음
 * - SVG는 자동 줄바꿈이 없으므로 <tspan>으로 줄바꿈 렌더링
 * - 셀 안에서만 보이도록 줄 수 제한 + 너무 길면 … 처리
 */
export default function MandalartGrid({ plan }) {
  const theme = useMemo(
    () => ({
      // 라이트 선(경계) 강화
      borderLight: "rgba(0,0,0,0.32)",
      borderStrongLight: "rgba(0,0,0,0.55)",

      // 다크 선(경계) 강화
      borderDark: "rgba(255,255,255,0.28)",
      borderStrongDark: "rgba(255,255,255,0.42)",

      // 라이트 색
      centerStrongLight: "#1E3A30",
      centerSoftLight: "rgba(30,58,48,0.10)",
      outerStrongLight: "#6B5A4A",
      outerSoftLight: "#E6DED6",

      // 다크 색(“더 밝게 보이게”)
      centerStrongDark: "rgba(127,240,200,0.34)",
      centerSoftDark: "rgba(127,240,200,0.20)",
      outerStrongDark: "rgba(230,222,214,0.40)",
      outerSoftDark: "rgba(230,222,214,0.16)",

      // 텍스트
      strongText: "#ffffff",
      softTextLight: "rgba(0,0,0,0.82)",
      softTextDark: "rgba(255,255,255,0.88)",
      outerStrongTextDark: "rgba(0,0,0,0.85)",
    }),
    []
  );

  // ✅ theme 상태를 안정적으로 유지
  const [isDark, setIsDark] = useState(() => {
    if (typeof document === "undefined") return false;
    return document.documentElement.getAttribute("data-theme") === "dark";
  });

  useEffect(() => {
    if (typeof document === "undefined") return;

    const el = document.documentElement;

    const read = () => setIsDark(el.getAttribute("data-theme") === "dark");
    read();

    // data-theme 바뀌는 걸 구독
    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === "attributes" && m.attributeName === "data-theme") {
          read();
        }
      }
    });

    obs.observe(el, { attributes: true });
    return () => obs.disconnect();
  }, []);

  if (!plan) return null;

  // =========================================================
  // 0) 공통 유틸: 3×3 ring index
  // =========================================================
  const getIdxIn3x3Ring = (r, c) => {
    if (r === 1 && c === 1) return null;
    if (r === 0 && c === 0) return 0;
    if (r === 0 && c === 1) return 1;
    if (r === 0 && c === 2) return 2;
    if (r === 1 && c === 0) return 3;
    if (r === 1 && c === 2) return 4;
    if (r === 2 && c === 0) return 5;
    if (r === 2 && c === 1) return 6;
    if (r === 2 && c === 2) return 7;
    return null;
  };

  const getCategoryIndexByOuterPos = (outerRow, outerCol) => {
    if (outerRow === 1 && outerCol === 1) return null;
    return getIdxIn3x3Ring(outerRow, outerCol);
  };

  // =========================================================
  // 1) SVG 텍스트 줄바꿈 렌더링 핵심
  //    - SVG는 자동 줄바꿈이 없어서 <tspan>으로 줄을 만든다
  //    - width 기반 정확 측정은 SVG에서 번거롭기 때문에
  //      "셀 너비 + 폰트 크기"로 안전한 글자수 기준(maxCharsPerLine)으로 처리
  // =========================================================

  /**
   * 단어 기반 줄바꿈 + 너무 긴 단어는 강제 분해
   * - 사용자가 \n(엔터)을 치면 그건 강제로 줄 나눔을 존중
   */
  const wrapToLines = ({
    text,
    maxCharsPerLine,
    maxLines,
  }) => {
    const value = String(text ?? "").trim();

    if (!value) return [];

    // 사용자의 엔터(\n)도 존중
    const paragraphs = value.split("\n");

    const out = [];
    for (const p of paragraphs) {
      const words = p.split(/\s+/).filter(Boolean);
      let line = "";

      // 빈 줄(엔터만 친 줄)
      if (words.length === 0) {
        out.push("");
        continue;
      }

      for (const w of words) {
        const candidate = line ? `${line} ${w}` : w;

        if (candidate.length <= maxCharsPerLine) {
          line = candidate;
        } else {
          // 현재 line을 확정
          if (line) out.push(line);

          // 단어 하나가 너무 길면 강제 분해
          if (w.length > maxCharsPerLine) {
            let chunk = "";
            for (const ch of w) {
              if ((chunk + ch).length <= maxCharsPerLine) {
                chunk += ch;
              } else {
                out.push(chunk);
                chunk = ch;
              }
              if (out.length >= maxLines) break;
            }
            line = chunk;
          } else {
            line = w;
          }
        }

        if (out.length >= maxLines) break;
      }

      if (out.length >= maxLines) break;
      if (line) out.push(line);

      if (out.length >= maxLines) break;
    }

    // maxLines 넘어가면 잘라내고 마지막 줄 … 처리
    let lines = out.slice(0, maxLines);

    if (out.length > maxLines) {
      const lastIdx = maxLines - 1;
      const raw = lines[lastIdx] ?? "";
      // 너무 길면 마지막을 줄이며 …
      const trimmed = raw.length > 0 ? raw.slice(0, Math.max(0, maxCharsPerLine - 1)) : raw;
      lines[lastIdx] = trimmed + "…";
    }

    // 마지막 줄도 maxChars 초과 방지
    lines = lines.map((l, i) => {
      if (l.length <= maxCharsPerLine) return l;
      if (i === maxLines - 1) return l.slice(0, Math.max(0, maxCharsPerLine - 1)) + "…";
      return l.slice(0, maxCharsPerLine);
    });

    return lines;
  };

  /**
   * 셀 가운데에 여러 줄 텍스트를 "진짜 가운데 정렬"로 그리기
   * - textAnchor="middle" 로 X 중앙
   * - y는 줄 수를 고려해 위로 올려서 수직 중앙 정렬
   */
  const MultiLineText = ({
    xCenter,
    yCenter,
    text,
    fontSize,
    fontWeight,
    fill,
    cellInnerWidthPx,  // padding 제외한 실제 텍스트 영역 너비(px)
    maxLines,
    lineHeightPx,
  }) => {
    // 대략적인 "한 글자 폭" 추정(모노스페이스 기준)
    // JetBrains/PressStart 같은 계열은 보통 0.55~0.65 * fontSize 정도로 안전
    const approxCharWidth = fontSize * 0.6;
    const maxCharsPerLine = Math.max(1, Math.floor(cellInnerWidthPx / approxCharWidth));

    const lines = wrapToLines({ text, maxCharsPerLine, maxLines });

    if (!lines.length) return null;

    // 수직 중앙 정렬: 첫 줄 y를 위로 올림
    const totalHeight = (lines.length - 1) * lineHeightPx;
    const startY = yCenter - totalHeight / 2;

    return (
      <text
        x={xCenter}
        y={startY}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={fontSize}
        fill={fill}
        fontWeight={fontWeight}
      >
        {lines.map((line, idx) => (
          <tspan
            key={idx}
            x={xCenter}
            y={startY + idx * lineHeightPx}
          >
            {line}
          </tspan>
        ))}
      </text>
    );
  };

  // =========================================================
  // 2) 레이아웃/크기
  // =========================================================
  const cellSize = 66;
  const pad = 10;
  const W = cellSize * 9 + pad * 2;
  const H = cellSize * 9 + pad * 2;

  // 셀 안쪽 padding(텍스트 영역 확보)
  const cellTextPad = 8;
  const cellInner = cellSize - cellTextPad * 2;

  // =========================================================
  // 3) 색상 계산 (isDark state 기반)
  // =========================================================
  const border = isDark ? theme.borderDark : theme.borderLight;
  const borderStrong = isDark ? theme.borderStrongDark : theme.borderStrongLight;

  const centerStrong = isDark ? theme.centerStrongDark : theme.centerStrongLight;
  const centerSoft = isDark ? theme.centerSoftDark : theme.centerSoftLight;

  const outerStrong = isDark ? theme.outerStrongDark : theme.outerStrongLight;
  const outerSoft = isDark ? theme.outerSoftDark : theme.outerSoftLight;

  const strongText = theme.strongText;
  const softText = isDark ? theme.softTextDark : theme.softTextLight;

  // 다크에서 outerStrong(밝은 토프)에 검정 글씨가 더 잘 보임
  const outerStrongText = isDark ? theme.outerStrongTextDark : strongText;

  return (
    <div style={{ display: "flex", justifyContent: "center", overflowX: "auto" }}>
      <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"               
      style={{
        display: "block",
        borderRadius: 14,
        maxWidth: W,             // 데스크탑에서 원래 크기 유지
        height: "auto"
        }}>

        {/* 바깥 큰 3×3 라인 강조 */}
        <line
          x1={pad + cellSize * 3}
          y1={pad}
          x2={pad + cellSize * 3}
          y2={H - pad}
          stroke={borderStrong}
          strokeWidth="2.6"
        />
        <line
          x1={pad + cellSize * 6}
          y1={pad}
          x2={pad + cellSize * 6}
          y2={H - pad}
          stroke={borderStrong}
          strokeWidth="2.6"
        />
        <line
          x1={pad}
          y1={pad + cellSize * 3}
          x2={W - pad}
          y2={pad + cellSize * 3}
          stroke={borderStrong}
          strokeWidth="2.6"
        />
        <line
          x1={pad}
          y1={pad + cellSize * 6}
          x2={W - pad}
          y2={pad + cellSize * 6}
          stroke={borderStrong}
          strokeWidth="2.6"
        />

        {Array.from({ length: 9 }).map((_, row) =>
          Array.from({ length: 9 }).map((_, col) => {
            const outerRow = Math.floor(row / 3);
            const outerCol = Math.floor(col / 3);
            const innerRow = row % 3;
            const innerCol = col % 3;

            const x = col * cellSize + pad;
            const y = row * cellSize + pad;

            const xCenter = x + cellSize / 2;
            const yCenter = y + cellSize / 2;

            // =========================================================
            // (A) 정중앙 최종목표
            // =========================================================
            if (row === 4 && col === 4) {
              return (
                <g key={`${row}-${col}`}>
                  <rect
                    x={x}
                    y={y}
                    width={cellSize}
                    height={cellSize}
                    fill={centerStrong}
                    stroke={borderStrong}
                    strokeWidth="1.9"
                  />

                  {/* ✅ cut 제거 + 2~3줄로 표시 */}
                  <MultiLineText
                    xCenter={xCenter}
                    yCenter={yCenter}
                    text={plan.title}
                    fontSize={11.5}
                    fontWeight="900"
                    fill={strongText}
                    cellInnerWidthPx={cellInner}
                    maxLines={3}
                    lineHeightPx={11.5}
                  />
                </g>
              );
            }

            // =========================================================
            // (B) 중앙 3×3(주변 8칸) = 카테고리명 표시
            // =========================================================
            if (outerRow === 1 && outerCol === 1) {
              const idx = getIdxIn3x3Ring(innerRow, innerCol);
              const catName = idx == null ? "" : plan.categories?.[idx]?.name || "";

              return (
                <g key={`${row}-${col}`}>
                  <rect
                    x={x}
                    y={y}
                    width={cellSize}
                    height={cellSize}
                    fill={centerSoft}
                    stroke={border}
                    strokeWidth="1"
                  />

                  {/* ✅ cut 제거 + 2줄 */}
                  <MultiLineText
                    xCenter={xCenter}
                    yCenter={yCenter}
                    text={catName}
                    fontSize={10}
                    fontWeight="800"
                    fill={softText}
                    cellInnerWidthPx={cellInner}
                    maxLines={2}
                    lineHeightPx={11}
                  />
                </g>
              );
            }

            // =========================================================
            // (C) 바깥 8개 보드
            // =========================================================
            const catIdx = getCategoryIndexByOuterPos(outerRow, outerCol);

            if (catIdx == null) {
              return (
                <g key={`${row}-${col}`}>
                  <rect
                    x={x}
                    y={y}
                    width={cellSize}
                    height={cellSize}
                    fill={outerSoft}
                    stroke={border}
                    strokeWidth="1"
                  />
                </g>
              );
            }

            // =========================================================
            // (D) 바깥 보드 중앙칸(카테고리명)
            // =========================================================
            if (innerRow === 1 && innerCol === 1) {
              const name = plan.categories?.[catIdx]?.name || "";

              return (
                <g key={`${row}-${col}`}>
                  <rect
                    x={x}
                    y={y}
                    width={cellSize}
                    height={cellSize}
                    fill={outerStrong}
                    stroke={border}
                    strokeWidth="1"
                  />

                  {/* ✅ cut 제거 + 2줄 */}
                  <MultiLineText
                    xCenter={xCenter}
                    yCenter={yCenter}
                    text={name}
                    fontSize={10}
                    fontWeight="900"
                    fill={outerStrongText}
                    cellInnerWidthPx={cellInner}
                    maxLines={2}
                    lineHeightPx={11}
                  />
                </g>
              );
            }

            // =========================================================
            // (E) 바깥 보드 하위 8칸
            // =========================================================
            const itemIdx = getIdxIn3x3Ring(innerRow, innerCol);
            const item =
              itemIdx == null ? "" : plan.categories?.[catIdx]?.items?.[itemIdx] || "";

            return (
              <g key={`${row}-${col}`}>
                <rect
                  x={x}
                  y={y}
                  width={cellSize}
                  height={cellSize}
                  fill={outerSoft}
                  stroke={border}
                  strokeWidth="1"
                />

                {/* ✅ cut 제거 + 3줄 (긴 문장/엔터 반영) */}
                <MultiLineText
                  xCenter={xCenter}
                  yCenter={yCenter}
                  text={item}
                  fontSize={9}
                  fontWeight="700"
                  fill={softText}
                  cellInnerWidthPx={cellInner}
                  maxLines={3}
                  lineHeightPx={10.5}
                />
              </g>
            );
          })
        )}
      </svg>
    </div>
  );
}
