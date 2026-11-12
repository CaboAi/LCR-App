// Lightweight offline smoke checks; these do not replace testing in a browser.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');
const elements = new Map();
function element(selector) {
  if (!elements.has(selector)) elements.set(selector, {
    innerHTML: '', textContent: '', className: '', dataset: {},
    classList: { toggle() {}, contains() { return false } },
    setAttribute() {}, addEventListener() {}, focus() {},
  });
  return elements.get(selector);
}
const ctx = { console, alert() {}, document: {
  documentElement: {}, querySelector: element, querySelectorAll: () => [],
  addEventListener() {},
} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname,'app.js'),'utf8'),ctx);
for (const lang of ['en','es']) for (const theme of ['coastal','neutral','editorial']) for (const screen of ['discover','property','dashboard']) {
  vm.runInContext(`lang='${lang}';theme='${theme}';screen='${screen}';render()`,ctx);
  const html = element('#concept').innerHTML;
  assert(html.includes('app-header') && html.includes('app-main'));
  assert(!html.includes('<main'));
  assert(html.includes('property.jpg') || screen === 'dashboard');
  assert(!/https?:\/\//.test(html));
}
for (const lang of ['en','es']) for (const [index,name,price] of [[0,'Casa del Mar','28,500'],[1,'Casa Arena','24,000'],[2,'La Terraza','31,500']]) {
  vm.runInContext(`lang='${lang}';screen='property';selectedListing=${index};render()`,ctx);
  assert(element('#concept').innerHTML.includes(name));
  assert(element('#concept').innerHTML.includes(price));
  const expectedAlt = lang === 'en' ? 'Courtyard of a sample coastal home' : 'Patio de casa costera de ejemplo';
  assert(element('#concept').innerHTML.includes(`alt="${expectedAlt}"`));
}
assert(fs.existsSync(path.join(__dirname,'property.jpg')));
console.log('PASS: 18 direction/screen/language render combinations; matching listing identity and English/Spanish gallery alt for all three listings; local asset present.');
console.log('NOTE: This smoke test does not evaluate CSS, keyboard focus, or browser rendering.');
