# Astryx + Expo web compatibility spike

Isolated fixture; no LCR application code, hosted project or database was changed. This is a compatibility sample, not a redesign or full-app verification.

## Versions

- Node 24.18.0, npm 11.16.0.
- Expo 58.0.14; Expo Router 58.0.23; React and React DOM 19.3.0; React Native 0.88.0; React Native Web 0.21.4; Metro 0.87.1.
- `@astryxdesign/core` 0.7.14; `@astryxdesign/theme-neutral` 0.7.14; `@stylexjs/stylex` 0.19.1.
- Headless Chrome 157.0.8103.40 on Windows; checks used a fresh, separate Chrome profile. No Safari, Firefox, real phone or screen reader was tested.

## Reproduce

From this fixture directory:

```powershell
npm ci --no-audit --no-fund
$env:CI='1'
node node_modules/expo/bin/cli export --platform web --output-dir dist --max-workers 2
node ssr-probe.mjs
```

The fixture manifest includes the required Expo Router dependencies from LCR. `app/_layout.tsx` imports Astryx reset, component CSS and neutral-theme CSS. `app/index.tsx` renders the actual Astryx Theme, Card, TextInput and Button under a React Native View. `ssr-probe.mjs` independently checks React DOM server rendering.

For the browser check, first start the server in one PowerShell window, from this directory, and leave it running:

```powershell
node serve-metro.cjs
```

In a second PowerShell window in this directory, launch a fresh headless Chrome profile, run the check, then stop that browser process:

```powershell
$profile = Join-Path (Get-Location).Path ('chrome-probe-' + [guid]::NewGuid().ToString('N'))
$chromeArgs = @('--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=41791', ('--user-data-dir="' + $profile + '"'), 'about:blank')
$chromeProc = Start-Process -FilePath 'C:\Program Files\Google\Chrome\Application\chrome.exe' -ArgumentList $chromeArgs -WindowStyle Hidden -PassThru
try {
  for ($i = 0; $i -lt 40; $i++) {
    try { Invoke-RestMethod -Uri 'http://127.0.0.1:41791/json/version' -TimeoutSec 1 | Out-Null; break }
    catch { Start-Sleep -Milliseconds 250 }
  }
  node cdp-probe.mjs
} finally { Stop-Process -Id $chromeProc.Id -ErrorAction SilentlyContinue }
```

The path above assumes the usual Chrome install. The profile is unique and disposable; remove the generated `chrome-probe-*` directory after Chrome exits if desired. Stop the fixture server with Ctrl+C in the first window. Both ports must be free. The server injects an observational script into each HTML response; it clicks Search once, focuses the input and records theme/style data without modifying the export on disk. The CDP script asserts those results, types accented text, uses Tab and presses Space. With the auto-click counted, expected output is:

```json
{"status":"pass","theme":"neutral","buttonRadius":"10px","typed":"San José del Cabo","focusAfterTab":{"tag":"BUTTON","text":"Search"},"beforeCount":"Searches: 1","count":"Searches: 2"}
```

The SSR and CDP scripts exit nonzero if an assertion fails. The injected page probe itself records observations and has no assertions.

## Observed results

- Installation succeeded with pinned package versions. npm reported the core package's postinstall script was not approved; its shipped code only prints an optional CLI setup suggestion. It was not needed for these checks.
- The first export attempt failed because the initial *fixture* omitted `expo-linking`, which the actual LCR app already declares. After adding LCR's relevant Expo Router dependencies, the export succeeded in 107 seconds with 3,064 modules. It emitted the Astryx reset (2.9 KB), component CSS (272 KB), and theme CSS (29 KB), output file sizes before compression.
- The server-rendering probe returned 2,507 characters of HTML with an input, a button and its label inside the React Native Web View.
- Headless Chrome loaded the actual Expo export. The rendered theme was `neutral`; the button had a 10px computed border radius; the input focused and a click incremented the counter. CDP typed `San José del Cabo`, Tab moved focus from the input to the Search button, and pressing Space increased the counter from one to two.

## Limits and next steps

This fixture uses LCR's framework versions, but it is not the full LCR app. It does not establish how Astryx global reset interacts with existing LCR styles, existing navigation, sign-in flows, production performance, mobile browsers, full internationalization, assistive technology, or other components. The measured bundle numbers are fixture outputs and not incremental production size. The framework build, CSS cascade with real screens, supported browsers, localization and accessibility require additional checks in the first implementation package.

Source worth retaining: `app.json`, `package.json`, `package-lock.json`, `app/_layout.tsx`, `app/index.tsx`, `ssr-probe.mjs`, `serve-metro.cjs`, and `cdp-probe.mjs`. Do not include `node_modules`, `dist`, browser profiles, or temporary esbuild/browser probe files in a pull request.
