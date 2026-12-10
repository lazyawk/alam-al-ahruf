import { spawn } from "node:child_process";
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/rc-" + port, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver; for (let i = 0; i < 50; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(ver.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable");
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
const mm = window.matchMedia.bind(window); window.matchMedia = (q) => /pointer: fine|hover: hover/.test(q) ? { matches: true, media: q, addEventListener(){}, removeEventListener(){}, addListener(){}, removeListener(){} } : mm(q);
window.__ev = []; window.__pl=[];
const o0 = Element.prototype.requestPointerLock; Element.prototype.requestPointerLock = function(o){ window.__pl.push("lock "+(o?JSON.stringify(o):"plain")+" :: "+new Error().stack.split("\n").slice(1,4).join(" < ")); return Promise.reject(new DOMException("x","NotAllowedError")); };
for (const t of ["pointerdown","mousedown","pointerup","mouseup","click","contextmenu","auxclick"]) document.addEventListener(t, (e) => window.__ev.push(t + " btn=" + e.button + " type=" + (e.pointerType||"") + " prevented=" + e.defaultPrevented + " target=" + e.target.tagName), true);
` });
await send("Page.navigate", { url: "http://127.0.0.1:8766/" }); await sleep(3500);
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1000);
await ev("window.__ev=[]");
const mouse = (type, button) => send("Input.dispatchMouseEvent", { type, x: 640, y: 450, button, buttons: type === "mouseReleased" ? 0 : 2, clickCount: 1 });
console.log("locks before right:", await ev("JSON.stringify(window.__pl)"));
await mouse("mousePressed", "right"); await mouse("mouseReleased", "right"); await sleep(500);
console.log((await ev("window.__ev")).join("\n")); console.log("locks:", JSON.stringify(await ev("window.__pl")));
ws.close(); chrome.kill();
