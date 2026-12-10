import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/v4n-" + port, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver; for (let i = 0; i < 50; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(ver.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  else if (d.method === "Runtime.exceptionThrown") errors.push("EXC " + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? "EVALERR " + (r.result.exceptionDetails.exception?.description || "") : r.result?.result?.value; };
const shot = async (n) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`/workspace/alam-al-ahruf-shots/${prefix}_${n}.png`, Buffer.from(s.result.data, "base64")); };
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Network.clearBrowserCookies");
await send("Page.navigate", { url }); await sleep(1500);
await ev("try{localStorage.clear()}catch(e){}; window.name=''; document.cookie.split(';').forEach(c=>{document.cookie=c.split('=')[0].trim()+'=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'})");
await send("Page.navigate", { url }); await sleep(4000);
const key = async (code, vk) => { await send("Input.dispatchKeyEvent", { type: "rawKeyDown", code, key: code, windowsVirtualKeyCode: vk }); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: vk }); await sleep(500); };
const nav = () => ev("(()=>{const d=[...document.querySelectorAll('div[aria-hidden=true]')].find(d=>d.lastElementChild&&d.lastElementChild.textContent.includes('🌀')); return d? JSON.stringify({display:d.style.display, tf:d.style.transform, arrow:d.firstElementChild.style.transform, label:d.lastElementChild.textContent}) : 'none'})()");
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1200);

const d = async () => JSON.parse(await ev("JSON.stringify(window.__swApi.dbg())"));
await send("Input.dispatchKeyEvent", { type: "rawKeyDown", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
await sleep(500);
await send("Input.dispatchKeyEvent", { type: "rawKeyDown", code: "KeyM", key: "m", windowsVirtualKeyCode: 77 });
await send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyM", key: "m", windowsVirtualKeyCode: 77 });
await sleep(400);
// release W while menu open (keyup lost scenario simulated by blur)
await ev("window.dispatchEvent(new Event('blur'))");
await send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyW", key: "w", windowsVirtualKeyCode: 87 });
await send("Input.dispatchKeyEvent", { type: "rawKeyDown", code: "KeyM", key: "m", windowsVirtualKeyCode: 77 });
await send("Input.dispatchKeyEvent", { type: "keyUp", code: "KeyM", key: "m", windowsVirtualKeyCode: 77 });
await sleep(1200);
const a = await d(); await sleep(1000); const b = await d();
console.log("after menu close with W released during menu: drift", Math.hypot(b.x - a.x, b.z - a.z).toFixed(2), "(expect 0)");
console.log("ERRORS:", errors.length);
ws.close(); chrome.kill();
