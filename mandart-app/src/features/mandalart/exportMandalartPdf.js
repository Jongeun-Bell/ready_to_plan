// src/features/mandalart/exportMandalartPdf.js
import jsPDF from "jspdf";

/**
 * ✅ html2canvas 안 씀
 * ✅ 만다라트 SVG를 직렬화 → PNG로 변환 → jsPDF에 넣음
 * ✅ CSS color() 파싱 에러 회피
 */
export async function exportMandalartPdf(plan, ownerName = "Guest", targetEl = null) {
  // 1) 타겟에서 svg 찾기
  const root = targetEl || document.querySelector(".mandalart-gridwrap");
  if (!root) {
    alert("만다라트 영역(.mandalart-gridwrap)을 찾지 못했어요.");
    return;
  }

  const svg = root.querySelector("svg");
  if (!svg) {
    alert("만다라트 SVG를 찾지 못했어요. (root 안에 svg가 없음)");
    return;
  }

  // 2) SVG를 문자열로 직렬화
  const cloned = svg.cloneNode(true);

  // ✅ 크기 고정(안 하면 이미지가 깨질 수 있음)
  const bboxW = svg.viewBox?.baseVal?.width || svg.getBoundingClientRect().width || 700;
  const bboxH = svg.viewBox?.baseVal?.height || svg.getBoundingClientRect().height || 700;

  cloned.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  cloned.setAttribute("width", String(bboxW));
  cloned.setAttribute("height", String(bboxH));

  const svgText = new XMLSerializer().serializeToString(cloned);

  // 3) SVG → 이미지 로드
  const svgBlob = new Blob([svgText], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(svgBlob);

  const img = new Image();
  img.decoding = "async";

  // ✅ 외부 리소스(폰트 등) 있으면 이슈날 수 있어서 safe
  img.crossOrigin = "anonymous";

  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = reject;
    img.src = url;
  });

  // 4) 이미지 → 캔버스 → PNG
  const scale = 2; // 해상도
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bboxW * scale);
  canvas.height = Math.round(bboxH * scale);

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    URL.revokeObjectURL(url);
    alert("캔버스 컨텍스트 생성 실패");
    return;
  }

  // 배경 흰색(원하면 투명도 가능)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  URL.revokeObjectURL(url);

  const pngData = canvas.toDataURL("image/png");

  // 5) PDF 생성 (만다라트는 가로가 넓어서 landscape 추천)
  const doc = new jsPDF({ unit: "pt", format: "a4", orientation: "landscape" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const margin = 48;

  // 헤더
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Mandalart Plan", margin, margin);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(`Owner: ${ownerName}`, margin, margin + 22);
  doc.text(`Final goal: ${plan?.title || "(untitled)"}`, margin, margin + 38);

  // 이미지 fit
  const headerH = 60;
  const maxW = pageW - margin * 2;
  const maxH = pageH - (margin + headerH) - margin;

  const imgW = canvas.width;
  const imgH = canvas.height;

  const ratio = Math.min(maxW / imgW, maxH / imgH);
  const drawW = imgW * ratio;
  const drawH = imgH * ratio;

  const x = (pageW - drawW) / 2;
  const y = margin + headerH;

  doc.addImage(pngData, "PNG", x, y, drawW, drawH);

  const safeTitle = String(plan?.title || "mandalart")
    .trim()
    .replace(/[\\/:*?"<>|]/g, "_")
    .slice(0, 60);

  doc.save(`${safeTitle}.pdf`);
}
