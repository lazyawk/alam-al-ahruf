import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/fl-" + port, "about:blank"], { stdio: "ignore" });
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
const mouse = (type, x, y, button = "left") => send("Input.dispatchMouseEvent", { type, x, y, button, buttons: type === "mouseReleased" ? 0 : button === "right" ? 2 : button === "middle" ? 4 : 1, clickCount: 1 });
const key = async (code, vk) => { await send("Input.dispatchKeyEvent", { type: "keyDown", code, key: code, windowsVirtualKeyCode: vk }); await send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: vk }); };
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
window.__pl = [];
if (location.hash.includes("desk")) { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => { const r = mm(q); const fake = (m) => ({ matches: m, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }); if (/pointer: fine|hover: hover/.test(q)) return fake(true); if (/pointer: coarse|hover: none/.test(q)) return fake(false); return r; }; }
if (location.hash.includes("deny")) { Element.prototype.requestPointerLock = function(o){ window.__pl.push({ o: o ? JSON.stringify(o) : "plain", res: "rejected NotAllowedError (test)" }); return Promise.reject(new DOMException("denied", "NotAllowedError")); }; }
else { const orig = Element.prototype.requestPointerLock; Element.prototype.requestPointerLock = function(o){ const rec = { o: o ? JSON.stringify(o) : "plain" }; window.__pl.push(rec); try { const r = orig.call(this, o); if (r && r.then) r.then(() => { rec.res = "resolved"; }, (e) => { rec.res = "rejected " + e.name; }); else rec.res = "void"; return r; } catch (e) { rec.res = "throw " + e.name; throw e; } }; }
` });
await send("Page.navigate", { url }); await sleep(4000);
const lockEl = () => ev("document.pointerLockElement ? document.pointerLockElement.tagName : 'none'");
const menuOpen = () => ev("[...document.querySelectorAll('div')].some(d => d.children.length===0 && d.textContent.includes('اسْتِرَاحَة'))");
const hint = () => ev("[...document.querySelectorAll('div')].filter(d => d.children.length===0 && (d.textContent.includes('Esc') || d.textContent.includes('اسْحَبِ الْفَأْرَةَ') || d.textContent.includes('قَفْلُ'))).map(d => d.textContent).join(' | ')");
const cm = (sel) => ev(`(()=>{const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2});document.querySelector('${sel}').dispatchEvent(e);return e.defaultPrevented})()`);
console.log("fine+hover desktop media:", await ev("matchMedia('(pointer: fine)').matches && matchMedia('(hover: hover)').matches"));
console.log("contextmenu prevented on canvas/body:", await cm("canvas"), await cm("body"));
console.log("selectstart/dragstart prevented:", await ev("(()=>{const a=new Event('selectstart',{bubbles:true,cancelable:true});document.querySelector('canvas').dispatchEvent(a);const b=new Event('dragstart',{bubbles:true,cancelable:true});document.querySelector('canvas').dispatchEvent(b);return a.defaultPrevented+'/'+b.defaultPrevented})()"));
console.log("middle-click mousedown prevented:", await ev("(()=>{const e=new MouseEvent('mousedown',{bubbles:true,cancelable:true,button:1});document.querySelector('canvas').dispatchEvent(e);return e.defaultPrevented})()"));
await mouse("mousePressed", 640, 470); await mouse("mouseReleased", 640, 470); // real click on intro play button? location of button ~ center
await sleep(300);
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1200);
console.log("after intro play: lock calls =", JSON.stringify(await ev("window.__pl")), "| locked:", await lockEl(), "| hint:", await hint());
await shot("a_hint");
await ev("window.__pl=[]");
await mouse("mousePressed", 640, 450); await mouse("mouseReleased", 640, 450); await sleep(1200);
console.log("after left click on view: lock calls =", JSON.stringify(await ev("window.__pl")), "| locked:", await lockEl(), "| hint:", await hint());
await shot("b_after_click");
// locked mouse look
await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 700, y: 450 }); await sleep(500);
await shot("c_mouselook");
// right click
await ev("window.__pl=[]");
await mouse("mousePressed", 640, 450, "right"); await mouse("mouseReleased", 640, 450, "right"); await sleep(400);
console.log("after right click: lock calls =", JSON.stringify(await ev("window.__pl")), "| locked:", await lockEl());
// Esc
await key("Escape", 27); await sleep(1200);
console.log("after Esc: locked:", await lockEl(), "| pause menu open:", await menuOpen());
await shot("d_esc_menu");
// Continue
const cont = await ev("(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.includes('تَابِعْ')); if(!b) return 'no continue'; const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)});})()");
try { const c = JSON.parse(cont); await mouse("mousePressed", c.x, c.y); await mouse("mouseReleased", c.x, c.y); } catch (e) { console.log("continue button not present"); }
await sleep(1200);
console.log("continue:", cont, "| locked:", await lockEl(), "| pause menu open:", await menuOpen());
await shot("e_continue");
// menu button
const mb = await ev("(()=>{const b=document.querySelector('button[aria-label=\"القائمة\"]'); if(!b) return 'no menu btn'; b.click(); return 'clicked';})()");
await sleep(1000);
console.log("menu button:", mb, "| locked:", await lockEl(), "| pause menu open:", await menuOpen());
await shot("f_menubtn");
console.log("ERRORS:", errors.length); errors.forEach((e) => console.log("  ", e));
ws.close(); chrome.kill();
