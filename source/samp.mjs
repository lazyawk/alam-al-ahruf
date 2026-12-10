import { spawn } from "node:child_process";
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/sp-" + port, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver; for (let i = 0; i < 50; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(ver.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable");
await send("Page.navigate", { url: "http://127.0.0.1:8767/" }); await sleep(4000);
const dbg = async () => JSON.parse(await ev("JSON.stringify(window.__swApi.dbg())"));
const kd = (code, vk, mods = 0) => send("Input.dispatchKeyEvent", { type: "rawKeyDown", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods });
const ku = (code, vk, mods = 0) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods });
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1200);
await kd("ShiftLeft", 16, 8); await kd("KeyD", 68);
let prev = await dbg(); let pt = Date.now();
for (let i = 0; i < 12; i++) {
  await sleep(250);
  const d = await dbg(); const now = Date.now();
  console.log(i, "dt", now - pt, "dx", (d.x - prev.x).toFixed(2), "dz", (d.z - prev.z).toFixed(2), "y", d.y.toFixed(2), "run", d.run, "speed", (Math.hypot(d.x - prev.x, d.z - prev.z) / ((now - pt) / 1000)).toFixed(2));
  prev = d; pt = now;
}
await ku("KeyD", 68); await ku("ShiftLeft", 16, 0);
ws.close(); chrome.kill();
