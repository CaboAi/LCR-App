import { LEASE_CSS } from "./leaseTemplate.shared";
import type { LeaseTemplateData } from "./leaseTemplate.shared";
import { escapeLeaseText, parseLeaseSignaturePng } from "./leaseTemplateSafety";
import { formatDateValue } from "../utils/formatDateValue";

// ---------------------------------------------------------------------------
// DEMO SCAFFOLDING — NOT A LEGAL DOCUMENT.
// This Spanish lease is a marked BORRADOR (draft) so the sign flow shows
// real-looking content. The genuine Mexican legal contrato de arrendamiento
// will replace this file later. Formal register (usted; Arrendador /
// Arrendatario) is intentional and differs from the app's informal "tú" UI.
// ---------------------------------------------------------------------------

// es-MX formatting: long Spanish dates, MXN currency.
const esDate = (d: string): string =>
  formatDateValue(
    d,
    {
      day: "numeric",
      month: "long",
      year: "numeric",
    },
    "es-MX",
  );
const esMoney = (n: number): string =>
  new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

export function renderLeaseEs(data: LeaseTemplateData): string {
  const signature =
    data.signatureBase64 === ""
      ? ""
      : parseLeaseSignaturePng(data.signatureBase64).dataUrl;
  const signed = signature !== "";
  const landlordSignature = data.landlordSignatureBase64
    ? parseLeaseSignaturePng(data.landlordSignatureBase64).dataUrl
    : "";
  const landlordSignatureCell = landlordSignature
    ? `<img src="${landlordSignature}" alt="Firma del Arrendador" />`
    : "Pendiente de firma";
  const tenantSignatureCell = signed
    ? `<img src="${signature}" alt="Firma del Arrendatario" />`
    : `<span style="color:#999;font-style:italic;">Pendiente de firma</span>`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>${LEASE_CSS}</style>
</head>
<body>

<h1>Contrato de Arrendamiento</h1>
<h2>Inmueble Residencial &middot; Los Cabos, Baja California Sur</h2>

<div class="draft-banner">Borrador — documento de demostración, sin validez legal</div>

<p class="date-line">Fecha de celebración: ${escapeLeaseText(esDate(data.startDate))}</p>

<div class="section-title">Declaraciones — Partes</div>
<p class="clause">Comparecen para la celebración del presente Contrato de Arrendamiento, por una parte ${escapeLeaseText(data.landlordName)} (en lo sucesivo, el «Arrendador»), y por la otra ${escapeLeaseText(data.renterName)} (en lo sucesivo, el «Arrendatario»), quienes manifiestan tener la capacidad legal necesaria para obligarse en los términos de las siguientes cláusulas.</p>
<table class="parties-table">
  <tr><td>Arrendador:</td><td>${escapeLeaseText(data.landlordName)}</td></tr>
  <tr><td>Arrendatario:</td><td>${escapeLeaseText(data.renterName)}</td></tr>
</table>

<div class="section-title">Objeto — Inmueble Arrendado</div>
<p class="clause">El Arrendador otorga en arrendamiento al Arrendatario, y este lo recibe a su entera satisfacción, el inmueble ubicado en ${escapeLeaseText(data.propertyAddress)}, ${escapeLeaseText(data.propertyCity)}, Baja California Sur, México (en lo sucesivo, el «Inmueble»), destinado exclusivamente para uso habitacional.</p>

<div class="section-title">Términos del Arrendamiento</div>
<table class="terms-table">
  <tr><td>Renta mensual</td><td>${escapeLeaseText(esMoney(data.monthlyRent))}</td></tr>
  <tr><td>Inicio de vigencia</td><td>${escapeLeaseText(esDate(data.startDate))}</td></tr>
  <tr><td>Término de vigencia</td><td>${escapeLeaseText(esDate(data.endDate))}</td></tr>
  <tr><td>Duración</td><td>${escapeLeaseText(data.leaseMonths)} meses</td></tr>
</table>

<div class="section-title">Cláusulas</div>

<div class="clause"><strong>PRIMERA. Renta.</strong> El Arrendatario se obliga a pagar al Arrendador una renta mensual de ${escapeLeaseText(esMoney(data.monthlyRent))}, pagadera por adelantado a más tardar el primer día de cada mes calendario, directamente con el Arrendador por el medio que convengan las partes.</div>

<div class="clause">El depósito y la renta se acuerdan directamente con el propietario o agente. LCR no procesa pagos.</div>

<div class="clause"><strong>TERCERA. Vigencia.</strong> El presente contrato tendrá una vigencia de ${escapeLeaseText(data.leaseMonths)} meses, comprendida del ${escapeLeaseText(esDate(data.startDate))} al ${escapeLeaseText(esDate(data.endDate))}. Concluido dicho plazo, el contrato podrá renovarse por acuerdo expreso y por escrito de ambas partes.</div>

<div class="clause"><strong>CUARTA. Conservación del Inmueble.</strong> El Arrendatario reconoce recibir el Inmueble en buen estado y en condiciones de habitabilidad, obligándose a conservarlo en el mismo estado, salvo el desgaste natural derivado de su uso ordinario. Cualquier modificación o mejora requerirá el consentimiento previo y por escrito del Arrendador.</div>

<div class="clause"><strong>QUINTA. Mantenimiento y reparaciones.</strong> El Arrendador será responsable de las reparaciones estructurales mayores y del mantenimiento de las instalaciones esenciales (hidráulicas, eléctricas y de aire acondicionado). El Arrendatario será responsable del mantenimiento menor, incluyendo el reemplazo de focos y filtros, así como de mantener el Inmueble limpio y libre de plagas.</div>

<div class="clause"><strong>SEXTA. Obligaciones del Arrendatario.</strong> El Arrendatario se obliga a destinar el Inmueble exclusivamente al uso habitacional convenido, a cubrir oportunamente los servicios que estén a su cargo y a no subarrendar ni ceder los derechos derivados del presente contrato sin la autorización previa y por escrito del Arrendador.</div>

<div class="clause"><strong>SÉPTIMA. Terminación anticipada.</strong> Cualquiera de las partes podrá dar por terminado el presente contrato mediante aviso por escrito con sesenta (60) días naturales de anticipación. El Arrendador podrá rescindir por incumplimiento grave.</div>

<div class="clause"><strong>OCTAVA. Legislación aplicable y jurisdicción.</strong> El presente contrato se rige por las disposiciones del Código Civil para el Estado de Baja California Sur, México. Para su interpretación y cumplimiento, las partes se someten a la jurisdicción de los tribunales competentes de Los Cabos, B.C.S., renunciando a cualquier otro fuero que pudiera corresponderles.</div>

<div class="signatures">
  <div class="section-title">Firmas</div>
  <div class="sig-row">
    <div class="sig-block">
      <div class="sig-label">Arrendador</div>
      <div class="sig-line">${landlordSignatureCell}</div>
      <div class="sig-name">${escapeLeaseText(data.landlordName)}</div>
      <div class="sig-date">${landlordSignature ? escapeLeaseText(esDate(data.landlordSignedDate || data.signedDate)) : ""}</div>
    </div>
    <div class="sig-block">
      <div class="sig-label">Arrendatario</div>
      <div class="sig-line">${tenantSignatureCell}</div>
      <div class="sig-name">${escapeLeaseText(data.renterName)}</div>
      <div class="sig-date">${signed ? `Firmado: ${escapeLeaseText(esDate(data.signedDate))}` : ""}</div>
    </div>
  </div>
</div>

<div class="footer">
  Generado por Los Cabos Rentals &middot; BORRADOR de demostración, sin validez legal
</div>

</body>
</html>`;
}
