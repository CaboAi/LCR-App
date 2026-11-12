import assert from 'node:assert/strict';

const base = 'http://127.0.0.1:41791';
const response = await fetch(`${base}/json/new?${encodeURIComponent('http://127.0.0.1:41790/')}`, { method: 'PUT' });
assert.ok(response.ok, `Chrome target creation failed: ${response.status}`);
const target = await response.json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const waiting = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !waiting.has(message.id)) return;
  const { resolve, reject } = waiting.get(message.id);
  waiting.delete(message.id);
  message.error ? reject(new Error(JSON.stringify(message.error))) : resolve(message.result);
};
const call = (method, params = {}) => new Promise((resolve, reject) => {
  const requestId = ++id;
  waiting.set(requestId, { resolve, reject });
  ws.send(JSON.stringify({ id: requestId, method, params }));
});
const evaljs = async (expression) => {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
};

try {
  await call('Runtime.enable');
  let result;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const probe = await evaljs(`document.querySelector('#probe')?.textContent ?? null`);
    if (probe) { result = JSON.parse(probe); break; }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(result, 'Timed out waiting for the served page probe');
  assert.equal(result.theme, 'neutral');
  assert.equal(result.button, true);
  assert.equal(result.input, true);
  assert.equal(result.inputFocused, true);
  assert.equal(result.counter, 'Searches: 1');
  assert.equal(result.buttonRadius, '10px');
  assert.ok(result.cssRuleCount.some((count) => count > 0));

  await evaljs(`(()=>{const input=document.querySelector('input');input.value='';input.focus()})()`);
  await call('Input.insertText', { text: 'San José del Cabo' });
  const typed = await evaljs(`document.querySelector('input').value`);
  assert.equal(typed, 'San José del Cabo');
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
  const focusAfterTab = await evaljs(`({tag:document.activeElement.tagName,text:document.activeElement.textContent.trim()})`);
  assert.deepEqual(focusAfterTab, { tag: 'BUTTON', text: 'Search' });
  const beforeCount = await evaljs(`document.querySelector('[data-testid=count]').textContent`);
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await call('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const count = await evaljs(`document.querySelector('[data-testid=count]').textContent`);
  assert.equal(beforeCount, 'Searches: 1');
  assert.equal(count, 'Searches: 2');
  console.log(JSON.stringify({ status: 'pass', theme: result.theme, buttonRadius: result.buttonRadius, typed, focusAfterTab, beforeCount, count }));
} finally {
  ws.close();
}
