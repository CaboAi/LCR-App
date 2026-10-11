import { LEASE_CSS } from "./leaseTemplate.shared";
import type { LeaseTemplateData } from "./leaseTemplate.shared";
import { escapeLeaseText, parseLeaseSignaturePng } from "./leaseTemplateSafety";

// ---------------------------------------------------------------------------
// DEMO SCAFFOLDING — NOT A LEGAL DOCUMENT.
// English translation of the Spanish draft (leaseTemplate.es.ts). Same structure
// and clauses, formal register (Landlord / Tenant). Marked as a draft like its
// Spanish counterpart; the genuine legal lease will replace this later.
// ---------------------------------------------------------------------------

// en-US formatting: long English dates, MXN currency (amounts are quoted in MXN).
const enDate = (d: string): string =>
  new Date(d).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
const enMoney = (n: number): string =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "MXN",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(n);

export function renderLeaseEn(data: LeaseTemplateData): string {
  const signature =
    data.signatureBase64 === ""
      ? ""
      : parseLeaseSignaturePng(data.signatureBase64).dataUrl;
  const signed = signature !== "";
  const tenantSignatureCell = signed
    ? `<img src="${signature}" alt="Tenant Signature" />`
    : `<span style="color:#999;font-style:italic;">Pending signature</span>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>${LEASE_CSS}</style>
</head>
<body>

<h1>Residential Lease Agreement</h1>
<h2>Residential Property &middot; Los Cabos, Baja California Sur</h2>

<div class="draft-banner">Draft — demonstration document, not legally valid</div>

<p class="date-line">Effective date: ${escapeLeaseText(enDate(data.startDate))}</p>

<div class="section-title">Recitals — Parties</div>
<p class="clause">The parties to this Lease Agreement are, on the one hand, ${escapeLeaseText(data.landlordName)} (hereinafter, the "Landlord"), and on the other, ${escapeLeaseText(data.renterName)} (hereinafter, the "Tenant"), each declaring that they have the legal capacity required to bind themselves under the terms of the following clauses.</p>
<table class="parties-table">
  <tr><td>Landlord:</td><td>${escapeLeaseText(data.landlordName)}</td></tr>
  <tr><td>Tenant:</td><td>${escapeLeaseText(data.renterName)}</td></tr>
</table>

<div class="section-title">Subject — Leased Property</div>
<p class="clause">The Landlord grants in lease to the Tenant, who receives it to their full satisfaction, the property located at ${escapeLeaseText(data.propertyAddress)}, ${escapeLeaseText(data.propertyCity)}, Baja California Sur, Mexico (hereinafter, the "Property"), to be used exclusively for residential purposes.</p>

<div class="section-title">Lease Terms</div>
<table class="terms-table">
  <tr><td>Monthly Rent</td><td>${escapeLeaseText(enMoney(data.monthlyRent))}</td></tr>
  <tr><td>Security Deposit</td><td>${escapeLeaseText(enMoney(data.depositAmount))}</td></tr>
  <tr><td>Term Start</td><td>${escapeLeaseText(enDate(data.startDate))}</td></tr>
  <tr><td>Term End</td><td>${escapeLeaseText(enDate(data.endDate))}</td></tr>
  <tr><td>Duration</td><td>${escapeLeaseText(data.leaseMonths)} months</td></tr>
</table>

<div class="section-title">Clauses</div>

<div class="clause"><strong>FIRST. Rent.</strong> The Tenant agrees to pay the Landlord a monthly rent of ${escapeLeaseText(enMoney(data.monthlyRent))}, payable in advance no later than the first day of each calendar month, through the Los Cabos Rentals platform or by bank transfer as the parties may agree. Payment delayed more than five (5) business days shall incur a contractual penalty equal to 5% of the monthly rent.</div>

<div class="clause"><strong>SECOND. Security Deposit.</strong> The Tenant shall deliver to the Landlord a security deposit in the amount of ${escapeLeaseText(enMoney(data.depositAmount))} prior to occupying the Property. Such deposit shall be returned within thirty (30) calendar days following termination of the agreement, less, where applicable, any damages exceeding normal wear and tear, unpaid rent, or cleaning costs.</div>

<div class="clause"><strong>THIRD. Term.</strong> This agreement shall have a term of ${escapeLeaseText(data.leaseMonths)} months, running from ${escapeLeaseText(enDate(data.startDate))} to ${escapeLeaseText(enDate(data.endDate))}. Upon expiry of said term, the agreement may be renewed by the express written consent of both parties.</div>

<div class="clause"><strong>FOURTH. Condition of the Property.</strong> The Tenant acknowledges receiving the Property in good and habitable condition and undertakes to keep it in the same condition, save for natural wear and tear resulting from ordinary use. Any alteration or improvement shall require the prior written consent of the Landlord.</div>

<div class="clause"><strong>FIFTH. Maintenance and Repairs.</strong> The Landlord shall be responsible for major structural repairs and for the maintenance of essential systems (plumbing, electrical, and air conditioning). The Tenant shall be responsible for minor maintenance, including replacing light bulbs and filters, and for keeping the Property clean and pest-free.</div>

<div class="clause"><strong>SIXTH. Tenant Obligations.</strong> The Tenant undertakes to use the Property exclusively for the agreed residential purpose, to pay in a timely manner the utilities for which they are responsible, and not to sublet or assign the rights arising from this agreement without the prior written authorization of the Landlord.</div>

<div class="clause"><strong>SEVENTH. Early Termination.</strong> Either party may terminate this agreement by written notice given sixty (60) calendar days in advance. Should the Tenant terminate early, the security deposit shall be applied in favor of the Landlord, unless otherwise agreed. The Landlord may rescind immediately for material breach, including non-payment of rent for more than fifteen (15) days.</div>

<div class="clause"><strong>EIGHTH. Governing Law and Jurisdiction.</strong> This agreement is governed by the provisions of the Civil Code for the State of Baja California Sur, Mexico. For its interpretation and performance, the parties submit to the jurisdiction of the competent courts of Los Cabos, B.C.S., waiving any other venue that may correspond to them.</div>

<div class="signatures">
  <div class="section-title">Signatures</div>
  <div class="sig-row">
    <div class="sig-block">
      <div class="sig-label">Landlord</div>
      <div class="sig-line"><span class="platform-note">Approved via platform</span></div>
      <div class="sig-name">${escapeLeaseText(data.landlordName)}</div>
      <div class="sig-date">Approved upon sending the lease</div>
    </div>
    <div class="sig-block">
      <div class="sig-label">Tenant</div>
      <div class="sig-line">${tenantSignatureCell}</div>
      <div class="sig-name">${escapeLeaseText(data.renterName)}</div>
      <div class="sig-date">${signed ? `Signed: ${escapeLeaseText(enDate(data.signedDate))}` : ""}</div>
    </div>
  </div>
</div>

<div class="footer">
  Generated by Los Cabos Rentals &middot; Demonstration draft, not legally valid
</div>

</body>
</html>`;
}
