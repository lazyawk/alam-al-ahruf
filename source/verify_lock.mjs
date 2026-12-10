// usage: node verify_lock.mjs <url> <prefix>
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/vl-" + port, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver; for (let i = 0; i < 50; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(ver.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  else if (d.method === "Runtime.exceptionThrown") errors.push("EXC " + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
  else if (d.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(d.params.type)) errors.push("console " + d.params.args.map((a) => a.value || a.description).join(" "));
  else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") errors.push("LOG " + d.params.entry.text);
  else if (d.method === "Network.responseReceived" && d.params.response.status >= 400) errors.push("HTTP " + d.params.response.status + " " + d.params.response.url);
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? "EVALERR " + r.result.exceptionDetails.text : r.result?.result?.value; };
const shot = async (n) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`/workspace/alam-al-ahruf-shots/${prefix}_${n}.png`, Buffer.from(s.result.data, "base64")); };
const mouse = (type, x, y, button = "left") => send("Input.dispatchMouseEvent", { type, x, y, button, buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
await send("Runtime.enable"); await send("Log.enable"); await send("Network.enable"); await send("Page.enable");
await send("Emulation.setTouchEmulationEnabled", { enabled: false });
await send("Emulation.setEmulatedMedia", { features: [{ name: "pointer", value: "fine" }, { name: "hover", value: "hover" }, { name: "any-pointer", value: "fine" }, { name: "any-hover", value: "hover" }] });
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
window.__pl = [];
if (location.hash.includes("desk")) { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => { const r = mm(q); const fake = (m) => ({ matches: m, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }); if (/pointer: fine|hover: hover/.test(q)) return fake(true); if (/pointer: coarse|hover: none/.test(q)) return fake(false); return r; }; }
if (location.hash.includes("deny")) { Element.prototype.requestPointerLock = function(){ window.__pl.push({opts:"denied-test", tag:this.tagName, res:"rejected NotAllowedError"}); return Promise.reject(new DOMException("denied","NotAllowedError")); }; }

const orig = Element.prototype.requestPointerLock;
Element.prototype.requestPointerLock = function(o){ const rec={opts:o?JSON.stringify(o):null, tag:this.tagName}; window.__pl.push(rec); try { const r = orig.call(this,o); if (r && r.then) r.then(()=>{rec.res="resolved"},(e)=>{rec.res="rejected "+e.name}); else rec.res="void"; return r; } catch(e){ rec.res="throw "+e.name; throw e; } };
window.__errs = []; document.addEventListener("pointerlockerror", () => window.__errs.push("pointerlockerror"));
` });
await send("Page.navigate", { url }); await sleep(4000);
console.log("desktop media (fine+hover):", await ev("matchMedia('(pointer: fine)').matches && matchMedia('(hover: hover)').matches"));
console.log("title:", await ev("document.title"));
// contextmenu on canvas and body
console.log("contextmenu defaultPrevented (canvas):", await ev("(()=>{const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2});document.querySelector('canvas').dispatchEvent(e);return e.defaultPrevented})()"));
console.log("contextmenu defaultPrevented (body):", await ev("(()=>{const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2});document.body.dispatchEvent(e);return e.defaultPrevented})()"));
console.log("selectstart prevented:", await ev("(()=>{const e=new Event('selectstart',{bubbles:true,cancelable:true});document.querySelector('canvas').dispatchEvent(e);return e.defaultPrevented})()"));
console.log("dragstart prevented:", await ev("(()=>{const e=new Event('dragstart',{bubbles:true,cancelable:true});document.querySelector('canvas').dispatchEvent(e);return e.defaultPrevented})()"));
console.log("middle mousedown prevented:", await ev("(()=>{const e=new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:1});document.querySelector('canvas').dispatchEvent(e);return e.defaultPrevented})()"));
await shot("1_intro");
// start the game through the intro button
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1500);
console.log("pointer lock calls after pressing play:", await ev("JSON.stringify(window.__pl)"));
await shot("2_hint");
console.log("hint text:", await ev("[...document.querySelectorAll('div')].map(d=>d.textContent).filter(t=>t.includes('Esc')||t.includes('اسْحَبِ')).join(' | ')"));
// click the 3D view with a real mouse event
await mouse("mousePressed", 640, 450); await mouse("mouseReleased", 640, 450); await sleep(1500);
console.log("pointer lock calls after canvas click:", await ev("JSON.stringify(window.__pl)"));
console.log("pointerLockElement:", await ev("String(document.pointerLockElement && document.pointerLockElement.tagName)"));
console.log("pointerlockerror events:", await ev("JSON.stringify(window.__errs)"));
await shot("3_after_click");
// drag-to-look fallback: left-drag on canvas
await mouse("mousePressed", 600, 450); await mouse("mouseMoved", 700, 450); await mouse("mouseMoved", 780, 450); await mouse("mouseReleased", 780, 450); await sleep(800);
await shot("4_drag_look");
// right click via mouse
await mouse("mousePressed", 640, 450, "right"); await mouse("mouseReleased", 640, 450, "right"); await sleep(300);
console.log("pointer lock calls after right click (should be unchanged):", await ev("JSON.stringify(window.__pl)"));
console.log("ERRORS:", errors.length); errors.forEach((e) => console.log("  ", e));
ws.close(); chrome.kill();
