import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/r2-" + port, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver; for (let i = 0; i < 50; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(ver.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  else if (d.method === "Runtime.exceptionThrown") errors.push("EXC " + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
  else if (d.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(d.params.type)) errors.push("console " + d.params.args.map((a) => a.value || a.description).join(" "));
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? "EVALERR " + (r.result.exceptionDetails.exception?.description || "") : r.result?.result?.value; };
const shot = async (n) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`/workspace/alam-al-ahruf-shots/${prefix}_${n}.png`, Buffer.from(s.result.data, "base64")); };
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
if (location.hash.includes("desk")) { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => { const r = mm(q); const fake = (m) => ({ matches: m, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }); if (/pointer: fine|hover: hover/.test(q)) return fake(true); if (/pointer: coarse|hover: none/.test(q)) return fake(false); return r; }; }
` });
await send("Page.navigate", { url }); await sleep(4000);
const dbg = async () => JSON.parse(await ev("JSON.stringify(window.__swApi.dbg())"));
const kd = (code, vk, mods = 0) => send("Input.dispatchKeyEvent", { type: "rawKeyDown", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods });
const ku = (code, vk, mods = 0) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods });
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1200);
// walk right along the beach (open area) for 1.0 s
async function leg(label, setup, teardown, ms = 1000) {
  if (setup) await setup();
  await kd("KeyD", 68);
  const a = await dbg(); await sleep(ms); const b = await dbg();
  await ku("KeyD", 68);
  if (teardown) await teardown();
  await sleep(200);
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  console.log(label, "dist", d.toFixed(2), "run:", b.run, "ride:", b.ride, "from", a.x.toFixed(1), a.z.toFixed(1), "to", b.x.toFixed(1), b.z.toFixed(1));
  return d;
}
const walk = await leg("WALK", null, null);
const run = await leg("RUN shift", () => kd("ShiftLeft", 16, 8), () => ku("ShiftLeft", 16, 0));
console.log("ratio run/walk:", (run / walk).toFixed(2));
await shot("running");
// double tap W then move with D
await kd("KeyW", 87); await ku("KeyW", 87); await sleep(100); await kd("KeyW", 87); await ku("KeyW", 87);
await sleep(100);
console.log("after double-tap W (standing):", JSON.stringify(await dbg()));
const dt = await leg("after double-tap W, hold D", null, null);
console.log("ratio:", (dt / walk).toFixed(2));
await sleep(300);
console.log("after stopping:", JSON.stringify(await dbg()));
console.log("ERRORS:", errors.length); errors.forEach((e) => console.log("  ", e));
ws.close(); chrome.kill();
