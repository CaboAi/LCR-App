// Shared types and styling for the lease templates. The actual clause text lives
// in the per-locale modules (leaseTemplate.es.ts / leaseTemplate.en.ts); the
// selector (leaseTemplate.ts) picks one. Kept here to avoid duplicating the CSS
// and to prevent a circular import between the selector and the locale modules.

export type LeaseTemplateData = {
  landlordName: string;
  renterName: string;
  propertyAddress: string;
  propertyCity: string;
  monthlyRent: number;
  startDate: string;
  endDate: string;
  leaseMonths: number;
  signatureBase64: string;
  signedDate: string;
  landlordSignatureBase64?: string;
  landlordSignedDate?: string;
  landlordSignerName?: string;
};

export type LeasePreviewData = Omit<
  LeaseTemplateData,
  "signatureBase64" | "signedDate"
>;

// Shared print stylesheet. `.draft-banner` marks demo scaffolding prominently.
export const LEASE_CSS = `
  @page { margin: 40px 50px; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Georgia', 'Times New Roman', serif;
    font-size: 13px;
    line-height: 1.6;
    color: #1a1a1a;
    padding: 40px 50px;
    max-width: 800px;
    margin: 0 auto;
  }
  h1 {
    font-size: 22px;
    text-align: center;
    margin-bottom: 4px;
    letter-spacing: 2px;
    text-transform: uppercase;
  }
  h2 {
    font-size: 13px;
    text-align: center;
    font-weight: normal;
    color: #666;
    margin-bottom: 24px;
  }
  .draft-banner {
    border: 2px solid #c0392b;
    background: #fdecea;
    color: #c0392b;
    text-align: center;
    font-weight: bold;
    text-transform: uppercase;
    letter-spacing: 1px;
    font-size: 12px;
    padding: 10px 12px;
    margin-bottom: 24px;
    border-radius: 4px;
  }
  .date-line {
    text-align: right;
    margin-bottom: 24px;
    font-style: italic;
    color: #555;
  }
  .section-title {
    font-size: 14px;
    font-weight: bold;
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-top: 24px;
    margin-bottom: 10px;
    padding-bottom: 4px;
    border-bottom: 1px solid #ccc;
  }
  .parties-table { width: 100%; margin-bottom: 8px; }
  .parties-table td { padding: 4px 0; vertical-align: top; }
  .parties-table td:first-child { font-weight: bold; width: 140px; }
  .terms-table { width: 100%; border-collapse: collapse; margin-bottom: 8px; }
  .terms-table td { padding: 6px 0; border-bottom: 1px solid #eee; }
  .terms-table td:first-child { width: 180px; color: #555; }
  .terms-table td:last-child { font-weight: bold; text-align: right; }
  .clause { margin-bottom: 14px; text-align: justify; }
  .clause strong { display: inline; margin-bottom: 2px; }
  .signatures { margin-top: 40px; page-break-inside: avoid; }
  .sig-row { display: flex; justify-content: space-between; margin-top: 30px; }
  .sig-block { width: 45%; }
  .sig-label {
    font-size: 11px;
    color: #888;
    text-transform: uppercase;
    letter-spacing: 1px;
    margin-bottom: 4px;
  }
  .sig-line {
    border-bottom: 1px solid #333;
    min-height: 50px;
    margin-bottom: 4px;
    display: flex;
    align-items: flex-end;
  }
  .sig-line img { max-height: 50px; max-width: 100%; }
  .sig-name { font-weight: bold; font-size: 12px; }
  .sig-date { font-size: 11px; color: #666; }
  .platform-note { font-style: italic; font-size: 11px; color: #888; }
  .footer {
    margin-top: 40px;
    text-align: center;
    font-size: 10px;
    color: #aaa;
    border-top: 1px solid #ddd;
    padding-top: 12px;
  }
`;
