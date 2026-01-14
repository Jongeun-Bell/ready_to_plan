// 파일: src/features/mandalart/exportMandalartPdf.js
import jsPDF from "jspdf";
import html2canvas from "html2canvas";

export async function exportMandalartPdf(plan, ownerName = "Guest") {
  const target = document.querySelector(".mandalart-gridwrap");
  if (!target) {
    alert("PDF로 내보낼 보드 영역(.mandalart-gridwrap)을 찾지 못했어요.");
    return;
  }

  const canvas = await html2canvas(target, {
    backgroundColor: "#ffffff",
    scale: 2,
    useCORS: true,
  });

  const imgData = canvas.toDataURL("image/png");

  // A4 (pt)
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const margin = 48;

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("Mandalart Plan", margin, margin);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(`Owner: ${ownerName}`, margin, margin + 22);
  doc.text(`Final goal: ${plan?.title || "(untitled)"}`, margin, margin + 38);

  // Image fit
  const maxW = pageW - margin * 2;
  const maxH = pageH - (margin + 60) - margin;

  const imgW = canvas.width;
  const imgH = canvas.height;

  const ratio = Math.min(maxW / imgW, maxH / imgH);
  const drawW = imgW * ratio;
  const drawH = imgH * ratio;

  const x = (pageW - drawW) / 2;
  const y = margin + 60;

  doc.addImage(imgData, "PNG", x, y, drawW, drawH, undefined, "FAST");
  doc.save(`mandalart_${plan?.id || Date.now()}.pdf`);
}
