import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";

function cloneNodeWithRenderedCharts(element) {
  const clone = element.cloneNode(true);
  const sourceCanvases = element.querySelectorAll("canvas");
  const clonedCanvases = clone.querySelectorAll("canvas");

  sourceCanvases.forEach((canvas, index) => {
    const image = document.createElement("img");
    image.src = canvas.toDataURL("image/png", 1);
    image.alt = "Диаграмма";
    image.style.width = `${canvas.clientWidth || canvas.width}px`;
    image.style.maxWidth = "100%";
    image.style.height = "auto";
    image.style.display = "block";

    clonedCanvases[index]?.replaceWith(image);
  });

  return clone;
}

function sanitizeFileName(title) {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-zа-я0-9]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "analytics-report";
}

function createExportRoot(preparedNode) {
  const root = document.createElement("div");
  root.style.position = "fixed";
  root.style.left = "-20000px";
  root.style.top = "0";
  root.style.width = `${Math.max(elementWidth(preparedNode), 1280)}px`;
  root.style.padding = "32px";
  root.style.background = "#ffffff";
  root.style.zIndex = "-1";
  root.style.pointerEvents = "none";

  preparedNode.style.width = "100%";
  preparedNode.style.maxWidth = "none";
  root.appendChild(preparedNode);
  document.body.appendChild(root);

  return root;
}

function elementWidth(element) {
  return element.scrollWidth || element.clientWidth || 1280;
}

function addCanvasPages(pdf, canvas) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const usableWidth = pageWidth - margin * 2;
  const usableHeight = pageHeight - margin * 2;
  const scale = usableWidth / canvas.width;
  const pageCanvasHeight = Math.floor(usableHeight / scale);
  let renderedHeight = 0;
  let pageIndex = 0;

  while (renderedHeight < canvas.height) {
    const sliceHeight = Math.min(pageCanvasHeight, canvas.height - renderedHeight);
    const pageCanvas = document.createElement("canvas");
    pageCanvas.width = canvas.width;
    pageCanvas.height = sliceHeight;

    const context = pageCanvas.getContext("2d");
    if (!context) {
      throw new Error("Не удалось подготовить страницу PDF.");
    }

    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
    context.drawImage(
      canvas,
      0,
      renderedHeight,
      canvas.width,
      sliceHeight,
      0,
      0,
      canvas.width,
      sliceHeight,
    );

    const imageData = pageCanvas.toDataURL("image/png", 1);
    const imageHeight = sliceHeight * scale;

    if (pageIndex > 0) {
      pdf.addPage();
    }

    pdf.addImage(imageData, "PNG", margin, margin, usableWidth, imageHeight, undefined, "FAST");
    renderedHeight += sliceHeight;
    pageIndex += 1;
  }
}

export async function exportAnalyticsPdf({ element, title }) {
  const preparedNode = cloneNodeWithRenderedCharts(element);
  const exportRoot = createExportRoot(preparedNode);

  try {
    const canvas = await html2canvas(preparedNode, {
      backgroundColor: "#ffffff",
      scale: Math.min(window.devicePixelRatio || 1.5, 2),
      useCORS: true,
      logging: false,
    });

    const pdf = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    addCanvasPages(pdf, canvas);
    pdf.save(`${sanitizeFileName(title)}.pdf`);
  } finally {
    exportRoot.remove();
  }
}
