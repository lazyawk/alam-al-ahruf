import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix, touch = "0"] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/rt-" + port, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver; for (let i = 0; i < 50; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(ver.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  else if (d.method === "Runtime.exceptionThrown") errors.push("EXC " + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
  else if (d.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(d.params.type)) errors.push("console " + d.params.args.map((a) => a.value || a.description).join(" "));
  else if (d.method === "Network.responseReceived" && d.params.response.status >= 400) errors.push("HTTP " + d.params.response.status + " " + d.params.response.url);
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? "EVALERR " + (r.result.exceptionDetails.exception?.description || "") : r.result?.result?.value; };
const shot = async (n) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`/workspace/alam-al-ahruf-shots/${prefix}_${n}.png`, Buffer.from(s.result.data, "base64")); };
await send("Runtime.enable"); await send("Page.enable");
const W = touch === "1" ? 1024 : 1280, H = touch === "1" ? 600 : 800;
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: touch === "1" });
if (touch === "1") await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
if (location.hash.includes("desk")) { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => { const r = mm(q); const fake = (m) => ({ matches: m, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }); if (/pointer: fine|hover: hover/.test(q)) return fake(true); if (/pointer: coarse|hover: none/.test(q)) return fake(false); return r; }; }
window.__pl = [];
const orig = Element.prototype.requestPointerLock; Element.prototype.requestPointerLock = function(o){ const rec = { o: o ? JSON.stringify(o) : "plain" }; window.__pl.push(rec); try { const r = orig.call(this, o); if (r && r.then) r.then(() => { rec.res = "resolved"; }, (e) => { rec.res = "rejected " + e.name; }); return r; } catch (e) { rec.res = "throw " + e.name; throw e; } };
` });
await send("Page.navigate", { url }); await sleep(4000);
const dbg = () => ev("JSON.stringify(window.__swApi.dbg())");
const locked = () => ev("document.pointerLockElement ? document.pointerLockElement.tagName : 'none'");
const key = async (code, vk, mods = 0) => { await send("Input.dispatchKeyEvent", { type: "rawKeyDown", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods }); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods }); };
const keyDown = (code, vk, mods = 0) => send("Input.dispatchKeyEvent", { type: "rawKeyDown", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods });
const keyUp = (code, vk, mods = 0) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: vk, modifiers: mods });
const mouse = (type, x, y, button = "left") => send("Input.dispatchMouseEvent", { type, x, y, button, buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
// start
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1200);
console.log("start:", await dbg());

async function measure(label, before, hold, after, ms = 1500) {
  await ev("window.__swApi.reset ? 0 : 0");
  if (before) await before();
  const p0 = JSON.parse(await dbg());
  if (hold) await hold(true);
  await keyDown("KeyD", 68);
  await sleep(ms);
  await keyUp("KeyD", 68);
  if (hold) await hold(false);
  await sleep(150);
  const p1 = JSON.parse(await dbg());
  const dist = Math.hypot(p1.x - p0.x, p1.z - p0.z);
  console.log(label, "distance in", ms, "ms:", dist.toFixed(2), "| run:", p1.run);
  if (after) await after();
  return dist;
}
if (touch !== "1") {
  const walk = await measure("WALK", null, null, null);
  await keyDown("ShiftLeft", 16, 8); await keyDown("KeyD", 68);
  const s0 = JSON.parse(await dbg()); await sleep(1500); const s1 = JSON.parse(await dbg());
  await keyUp("KeyD", 68); await keyUp("ShiftLeft", 16, 0); await sleep(200);
  const run = Math.hypot(s1.x - s0.x, s1.z - s0.z);
  console.log("RUN (shift down BEFORE W) distance 1500ms:", run.toFixed(2), "run flag:", s1.run, "ratio:", (run / walk).toFixed(2), JSON.stringify(s0), JSON.stringify(s1));
  await shot("run_shift");
  console.log("run/walk ratio:", (run / walk).toFixed(2));
  await shot("run_shift");
  // double-tap D
  await key("KeyD", 68); await sleep(80); await keyDown("KeyD", 68);
  await sleep(1200);
  console.log("after double-tap D + hold W:", await dbg());
  await keyUp("KeyD", 68); await sleep(400);
  console.log("after releasing W (movement stopped):", await dbg());
} else {
  // run button
  const btn = await ev("(()=>{const b=document.querySelector('button[aria-label=\"اركض\"]'); if(!b) return null; const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),pressed:b.getAttribute('aria-pressed')})})()");
  console.log("run button:", btn);
  await shot("touch_run_button");
}
console.log("ERRORS:", errors.length); errors.forEach((e) => console.log("  ", e));
ws.close(); chrome.kill();
