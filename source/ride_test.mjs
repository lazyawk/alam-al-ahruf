import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/rd-" + port, "about:blank"], { stdio: "ignore" });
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
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? "EVALERR" : r.result?.result?.value; };
const shot = async (n) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`/workspace/alam-al-ahruf-shots/${n}.png`, Buffer.from(s.result.data, "base64")); };
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: "http://127.0.0.1:8767/" }); await sleep(1500);
await ev(`document.cookie.split(";").forEach((c) => { document.cookie = c.split("=")[0].trim() + "=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/"; }); window.name = "";`);
await ev(`localStorage.setItem("saad-world-v1", JSON.stringify({ done: Array(28).fill(0).map((_, i) => (i < 3 ? 1 : 0)), quest: 3, got: 0, troph: [0,0,0,0], cos: [0,0,0,0], ride: false, mute: true, ts: 9 }))`);
await send("Page.navigate", { url: "http://127.0.0.1:8767/?r=2" }); await sleep(4000);
const dbg = async () => JSON.parse(await ev("JSON.stringify(window.__swApi.dbg())"));
const kd = (code, vk, mods = 0) => send("Input.dispatchKeyEvent", { type: "rawKeyDown", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods });
const ku = (code, vk, mods = 0) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods });
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1200);
console.log("start", JSON.stringify(await dbg()));
await kd("KeyE", 69); await ku("KeyE", 69); await sleep(500);
console.log("after E:", JSON.stringify(await dbg()));
await shot("ride_e");
await kd("KeyE", 69); await ku("KeyE", 69); await sleep(500);
console.log("after E again:", JSON.stringify(await dbg()));
await kd("KeyE", 69); await ku("KeyE", 69); await sleep(500);
async function leg(label, shift) {
  if (shift) await kd("ShiftLeft", 16, 8);
  await kd("KeyD", 68);
  const a = await dbg(); await sleep(700); const b = await dbg();
  await ku("KeyD", 68); if (shift) await ku("ShiftLeft", 16, 0);
  await sleep(200);
  console.log(label, "speed", (Math.hypot(b.x - a.x, b.z - a.z) / 0.7).toFixed(2), "ride", b.ride, "run", b.run);
}
await leg("ride walk", false);
await leg("ride gallop (shift)", true);
await shot("ride_gallop");
console.log("ERRORS:", errors.length);
ws.close(); chrome.kill();
