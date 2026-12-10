import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/kt-" + port, "about:blank"], { stdio: "ignore" });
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
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
if (location.hash.includes("desk")) { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => { const r = mm(q); const fake = (m) => ({ matches: m, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }); if (/pointer: fine|hover: hover/.test(q)) return fake(true); if (/pointer: coarse|hover: none/.test(q)) return fake(false); return r; }; }
window.__pl = [];
const orig = Element.prototype.requestPointerLock; Element.prototype.requestPointerLock = function(o){ const rec = { o: o ? JSON.stringify(o) : "plain" }; window.__pl.push(rec); try { const r = orig.call(this, o); if (r && r.then) r.then(() => { rec.res = "resolved"; }, (e) => { rec.res = "rejected " + e.name; }); return r; } catch (e) { rec.res = "throw " + e.name; throw e; } };
window.__tab = []; window.addEventListener("keydown", (e) => { if (e.code === "Tab") setTimeout(() => window.__tab.push(e.defaultPrevented), 0); });
` });
await send("Page.navigate", { url }); await sleep(4000);
const dbg = async () => JSON.parse(await ev("JSON.stringify(window.__swApi.dbg())"));
const locked = () => ev("document.pointerLockElement ? document.pointerLockElement.tagName : 'none'");
const menuOpen = () => ev("[...document.querySelectorAll('div')].some(d => d.children.length===0 && d.textContent.includes('اسْتِرَاحَة'))");
const kd = (code, vk, mods = 0, key) => send("Input.dispatchKeyEvent", { type: "rawKeyDown", code, key: key || code, windowsVirtualKeyCode: vk, modifiers: mods });
const ku = (code, vk, mods = 0, key) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key: key || code, windowsVirtualKeyCode: vk, modifiers: mods });
const tap = async (code, vk, mods = 0, key) => { await kd(code, vk, mods, key); await ku(code, vk, mods, key); await sleep(350); };
const mouse = (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
const clickSel = async (sel) => { const p = await ev(`(()=>{const b=document.querySelector(${JSON.stringify(sel)}); if(!b) return null; const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)})})()`); if (!p) return "missing " + sel; const c = JSON.parse(p); await mouse("mousePressed", c.x, c.y); await mouse("mouseReleased", c.x, c.y); await sleep(500); return "clicked " + sel; };
const btnPressed = (label) => ev(`(()=>{const b=document.querySelector('button[aria-label="${label}"]'); return b ? b.getAttribute("aria-pressed") : "nobtn"})()`);

await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1500);
console.log("after play: locked =", await locked(), "| lock calls:", JSON.stringify(await ev("window.__pl")));
await shot("1_locked_hint");
// Space jump
await tap("Space", 32, 0, " ");
// check jump via y samples
await kd("Space", 32, 0, " "); let maxY = 0; for (let i = 0; i < 8; i++) { await sleep(60); maxY = Math.max(maxY, (await dbg()).y); } await ku("Space", 32, 0, " ");
console.log("Space jump: max y =", maxY.toFixed(2));
// E ride: horse not unlocked maybe
await tap("KeyE", 69);
console.log("E ride (horse unlocked? see ride):", JSON.stringify(await dbg()));
// N mute
const muteBefore = (await dbg()).mute; await tap("KeyN", 78); const muteAfter = (await dbg()).mute;
console.log("N mute:", muteBefore, "->", muteAfter);
// R run toggle
await tap("KeyR", 82); console.log("R run toggle: run button pressed =", await btnPressed("اركض"));
await tap("KeyR", 82); console.log("R again: run button pressed =", await btnPressed("اركض"));
// Alt releases lock quietly
await tap("AltLeft", 18, 1, "Alt");
console.log("after Alt: locked =", await locked(), "| pause menu open =", await menuOpen());
await shot("2_after_alt");
// click HUD sound button with mouse
const m0 = (await dbg()).mute;
console.log(await clickSel('button[aria-label="الصوت"]'), "| mute", m0, "->", (await dbg()).mute, "| locked =", await locked());
// click run button
console.log(await clickSel('button[aria-label="اركض"]'), "| run pressed =", await btnPressed("اركض"), "| locked =", await locked());
await shot("3_hud_clicked");
// click 3D view re-locks
await ev("window.__pl=[]");
await mouse("mousePressed", 640, 420); await mouse("mouseReleased", 640, 420); await sleep(800);
console.log("after click on 3D view: locked =", await locked(), "| lock calls:", JSON.stringify(await ev("window.__pl")));
// Tab
await tap("Tab", 9, 0, "Tab");
console.log("after Tab: locked =", await locked(), "| menu open =", await menuOpen(), "| Tab defaultPrevented log:", JSON.stringify(await ev("window.__tab")), "| activeElement:", await ev("document.activeElement.tagName"));
await shot("4_tab_menu");
// M closes menu
await tap("KeyM", 77);
console.log("after M: menu open =", await menuOpen(), "| locked =", await locked());
// Esc pauses
await mouse("mousePressed", 640, 420); await mouse("mouseReleased", 640, 420); await sleep(800);
console.log("relock click: locked =", await locked()); await shot("5_locked");
await tap("Escape", 27, 0, "Escape");
console.log("after Esc: locked =", await locked(), "| menu open =", await menuOpen());
console.log("ERRORS:", errors.length); errors.forEach((e) => console.log("  ", e));
ws.close(); chrome.kill();
