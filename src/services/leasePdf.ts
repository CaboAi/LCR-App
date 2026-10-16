import { getLeaseTemplate } from "../templates/leaseTemplate";
import type { LeaseTemplateData } from "../templates/leaseTemplate";

export async function generateLeasePdf(
  data: LeaseTemplateData,
  locale: string,
): Promise<Blob> {
  const html = getLeaseTemplate(locale, data);
  // The package's dist entry embeds old jsPDF/DOMPurify copies. Build its source
  // so the app actually uses the security versions in our lockfile.
  const html2pdf = (await import("html2pdf.js/src/index.js")).default;
  const wrapper = document.createElement("div");
  wrapper.style.position = "absolute";
  wrapper.style.left = "-9999px";
  wrapper.style.top = "0";
  const container = document.createElement("div");
  container.innerHTML = html;
  container.style.width = "800px";
  // html2pdf clones its source: keep that source in normal flow so its cloned
  // parent has a nonzero height. Only the outer wrapper is positioned offscreen.
  wrapper.appendChild(container);
  document.body.appendChild(wrapper);
  try {
    const pdfBlob: Blob = await html2pdf()
      .set({
        margin: 0,
        filename: "lease.pdf",
        image: { type: "jpeg", quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "px", format: [800, 1130], orientation: "portrait" },
      })
      .from(container)
      .outputPdf("blob");
    return pdfBlob;
  } finally {
    document.body.removeChild(wrapper);
  }
}
