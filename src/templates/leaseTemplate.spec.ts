import assert from "node:assert/strict";
import { test } from "node:test";
import { renderLeaseEn } from "./leaseTemplate.en";
import { renderLeaseEs } from "./leaseTemplate.es";
import {
  getLeaseTemplate,
  getLeaseTemplatePreview,
  resolveLeaseLocale,
} from "./leaseTemplate";
import { LEASE_CSS, type LeaseTemplateData } from "./leaseTemplate.shared";

// Real 1x1 PNG fixture; template tests verify embedding, not image decoding.
const signature =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l9sAAAAASUVORK5CYII=";
const fixture: LeaseTemplateData = {
  landlordName: "José Núñez",
  renterName: "María López",
  propertyAddress: "Calle del Mar 12",
  propertyCity: "San José del Cabo",
  monthlyRent: 25000,
  leaseMonths: 12,
  startDate: "2026-10-15T12:00:00Z",
  endDate: "2027-10-15T12:00:00Z",
  signedDate: "2026-10-14T12:00:00Z",
  signatureBase64: signature,
};
for (const [language, render, expected] of [
  ["en", renderLeaseEn, "October 13, 2026"],
  ["es", renderLeaseEs, "13 de octubre de 2026"],
] as const) {
  test(`${language}: lease calendar dates retain their day in Los Cabos`, () => {
    const previousZone = process.env.TZ;
    process.env.TZ = "America/Mazatlan";
    try {
      const html = render({
        ...fixture,
        startDate: "2026-10-13",
        endDate: "2027-10-13",
      });
      assert.ok(html.includes(expected), `Expected lease date ${expected}`);
    } finally {
      if (previousZone === undefined) delete process.env.TZ;
      else process.env.TZ = previousZone;
    }
  });
}
const renderers = [
  {
    name: "direct English",
    locale: "en-US",
    preview: false,
    render: renderLeaseEn,
  },
  {
    name: "direct Spanish",
    locale: "es-MX",
    preview: false,
    render: renderLeaseEs,
  },
  {
    name: "selector English",
    locale: "en-US",
    preview: false,
    render: (d: LeaseTemplateData) => getLeaseTemplate("en-US", d),
  },
  {
    name: "selector Spanish",
    locale: "es-MX",
    preview: false,
    render: (d: LeaseTemplateData) => getLeaseTemplate("es-MX", d),
  },
  {
    name: "preview English",
    locale: "en-US",
    preview: true,
    render: (d: LeaseTemplateData) => getLeaseTemplatePreview("en-US", d),
  },
  {
    name: "preview Spanish",
    locale: "es-MX",
    preview: true,
    render: (d: LeaseTemplateData) => getLeaseTemplatePreview("es-MX", d),
  },
] as const;
const payload = `<img src=x onerror="alert('x')"> & &lt;script&gt; José`;
const escapedPayload =
  "&lt;img src=x onerror=&quot;alert(&#39;x&#39;)&quot;&gt; &amp; &amp;lt;script&amp;gt; José";

for (const renderer of renderers) {
  for (const field of [
    "landlordName",
    "renterName",
    "propertyAddress",
    "propertyCity",
    "leaseMonths",
  ] as const) {
    test(`${renderer.name}: escapes runtime ${field} markup without decoding entities`, () => {
      const data = {
        ...fixture,
        [field]: payload,
      } as unknown as LeaseTemplateData;
      const html = renderer.render(data);
      assert.ok(html.includes(escapedPayload));
      assert.ok(!html.includes(payload));
      assert.ok(!html.includes("<img src=x"));
      assert.ok(!html.includes("<script>"));
    });
  }
  test(`${renderer.name}: preserves print CSS, draft notice, accents and pinned formatting`, () => {
    const html = renderer.render(fixture);
    assert.ok(html.includes(`<style>${LEASE_CSS}</style>`));
    assert.ok(
      html.includes(renderer.locale === "en-US" ? 'lang="en"' : 'lang="es"'),
    );
    assert.ok(
      html.includes(
        renderer.locale === "en-US"
          ? "Draft — demonstration document, not legally valid"
          : "Borrador — documento de demostración, sin validez legal",
      ),
    );
    assert.ok(html.includes("José Núñez"));
    assert.ok(html.includes("María López"));
    const money = new Intl.NumberFormat(renderer.locale, {
      style: "currency",
      currency: "MXN",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(fixture.monthlyRent);
    const date = new Date(fixture.startDate).toLocaleDateString(
      renderer.locale,
      { month: "long", day: "numeric", year: "numeric" },
    );
    assert.ok(html.includes(money));
    assert.ok(html.includes(date));
    assert.ok(
      html.includes(renderer.locale === "en-US" ? "12 months" : "12 meses"),
    );
    if (renderer.preview) {
      assert.ok(!html.includes('<img src="'));
      assert.ok(
        html.includes(
          renderer.locale === "en-US"
            ? "Pending signature"
            : "Pendiente de firma",
        ),
      );
    } else assert.ok(html.includes(`<img src="${signature}"`));
  });
  test(`${renderer.name}: unsigned document keeps the pending signature cell`, () => {
    const html = renderer.render({ ...fixture, signatureBase64: "" });
    assert.ok(!html.includes('<img src="'));
    assert.ok(
      html.includes(
        renderer.locale === "en-US"
          ? "Pending signature"
          : "Pendiente de firma",
      ),
    );
  });
  if (!renderer.preview) {
    for (const [label, value] of [
      ["attribute injection", `${signature}\" onerror=\"alert(1)`],
      ["external URL", "https://synthetic.invalid/signature.png"],
      ["SVG", "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="],
      ["HTML", "data:text/html;base64,PHNjcmlwdD4="],
      ["wrong PNG bytes", "data:image/png;base64,PHNjcmlwdD4="],
    ] as const) {
      test(`${renderer.name}: rejects ${label} signature before HTML emission`, () => {
        assert.throws(() =>
          renderer.render({ ...fixture, signatureBase64: value }),
        );
      });
    }
  }
}
test("lease selector retains language fallback behavior", () => {
  assert.equal(resolveLeaseLocale(undefined), "es");
  assert.equal(resolveLeaseLocale("fr"), "es");
  assert.equal(resolveLeaseLocale("en-US"), "en");
  assert.equal(resolveLeaseLocale("es-MX"), "es");
});

for (const [locale, render] of [
  ["en", renderLeaseEn],
  ["es", renderLeaseEs],
] as const) {
  test(`${locale}: final document embeds both personal signatures and never claims approval on sending`, () => {
    const html = render({
      ...fixture,
      landlordSignatureBase64: signature,
      landlordSignedDate: fixture.signedDate,
    });
    assert.equal((html.match(/<img src=/g) || []).length, 2);
    assert.ok(
      !/Approved via platform|Approved upon sending|Aprobado mediante|Aprobado al enviar/.test(
        html,
      ),
    );
    assert.ok(
      html.includes(
        locale === "en"
          ? "LCR does not process payments."
          : "LCR no procesa pagos.",
      ),
    );
  });
  test(`${locale}: hostile landlord signature is rejected before HTML emission`, () => {
    assert.throws(() =>
      render({
        ...fixture,
        landlordSignatureBase64: "https://untrusted.invalid/signature.png",
      }),
    );
  });
}
