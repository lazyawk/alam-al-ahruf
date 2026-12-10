// usage: node verify.mjs <url> <prefix> [w h touch]
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix, W = "1280", H = "800", touch = "0"] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/vf-" + port, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ver; for (let i = 0; i < 50; i++) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); break; } catch { await sleep(200); } }
const ws = new WebSocket(ver.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map(); const errors = [], logs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d); pend.delete(d.id); }
  else if (d.method === "Runtime.exceptionThrown") errors.push("EXC " + (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text));
  else if (d.method === "Runtime.consoleAPICalled" && ["error", "assert"].includes(d.params.type)) errors.push("console." + d.params.type + " " + d.params.args.map((a) => a.value || a.description).join(" "));
  else if (d.method === "Log.entryAdded" && d.params.entry.level === "error") errors.push("LOG " + d.params.entry.text + " " + (d.params.entry.url || ""));
  else if (d.method === "Network.responseReceived" && d.params.response.status >= 400) errors.push("HTTP " + d.params.response.status + " " + d.params.response.url);
};
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const shot = async (n) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`/workspace/alam-al-ahruf-shots/${prefix}_${n}.png`, Buffer.from(s.result.data, "base64")); };
await send("Runtime.enable"); await send("Log.enable"); await send("Network.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 1, mobile: touch === "1" });
if (touch === "1") await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await send("Page.navigate", { url }); await sleep(4000);
console.log("title:", await ev("document.title"), "| lang/dir:", await ev("document.documentElement.lang+'/'+document.documentElement.dir"));
console.log("viewport meta:", await ev("document.querySelector('meta[name=viewport]').content"));
console.log("canvas:", await ev("(()=>{const c=document.querySelector('canvas');return c?c.width+'x'+c.height:'none'})()"));
await shot("1_intro");
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(2500);
await shot("2_world");
// drag the joystick area / jump / camera drag (touch or mouse)
const tp = async (type, x, y) => send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
const mouse = async (type, x, y) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
const jy = +H - 150;
if (touch === "1") { await tp("touchStart", 100, jy); await tp("touchMove", 140, jy - 60); await sleep(1500); await tp("touchMove", 160, jy - 70); await sleep(1500); await tp("touchEnd"); }
else { await mouse("mousePressed", 100, jy); await mouse("mouseMoved", 140, jy - 60); await sleep(1500); await mouse("mouseMoved", 160, jy - 70); await sleep(1500); await mouse("mouseReleased", 160, jy - 70); }
await shot("3_moved");
const saved = await ev("localStorage.getItem('saad-world-v1')");
console.log("localStorage save written:", !!saved, saved ? saved.slice(0, 60) : "");
await sleep(500);
console.log("sw supported/https:", await ev("('serviceWorker' in navigator)+' '+location.protocol"));
console.log("ERRORS:", errors.length); errors.forEach((e) => console.log("  ", e));
ws.close(); chrome.kill();
