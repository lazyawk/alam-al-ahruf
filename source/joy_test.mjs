import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/jt-" + port, "about:blank"], { stdio: "ignore" });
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
const shot = async (n) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`/workspace/alam-al-ahruf-shots/${prefix}_${n}.png`, Buffer.from(s.result.data, "base64")); };
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1024, height: 600, deviceScaleFactor: 1, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await send("Page.navigate", { url }); await sleep(4000);
const dbg = async () => JSON.parse(await ev("JSON.stringify(window.__swApi.dbg())"));
const pressed = () => ev("document.querySelector('button[aria-label=\"اركض\"]').getAttribute('aria-pressed')");
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1200);
const jc = JSON.parse(await ev("(()=>{const k=document.querySelector('[style*=\"left: 14px\"]'); return null})()") || "null");
// joystick base: find element with joystick emoji
const base = JSON.parse(await ev("(()=>{const e=[...document.querySelectorAll('div')].find(d=>d.children.length===0 && d.textContent==='🕹️'); const r=e.parentElement.getBoundingClientRect(); return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2,r:r.width/2})})()"));
console.log("joystick base", JSON.stringify(base));
const tp = (type, x, y) => send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y, id: 1 }] });
async function push(frac, label) {
  const R = 58; // short screen radius
  await tp("touchStart", base.x, base.y);
  await tp("touchMove", base.x + R * frac, base.y);
  await sleep(300);
  const a = await dbg(); await sleep(800); const b = await dbg();
  const sp = Math.hypot(b.x - a.x, b.z - a.z) / 0.8;
  console.log(label, "push", frac, "| run:", b.run, "| run button pressed:", await pressed(), "| speed", sp.toFixed(2));
  await shot(label);
  await tp("touchEnd");
  await sleep(400);
  console.log("   after release:", JSON.stringify(await dbg()), "button pressed:", await pressed());
}
await push(0.6, "joy60");
await push(1.0, "joy100");
// run button tap toggles
const rb = JSON.parse(await ev("(()=>{const b=document.querySelector('button[aria-label=\"اركض\"]'); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.left+r.width/2,y:r.top+r.height/2})})()"));
await tp("touchStart", rb.x, rb.y); await tp("touchEnd"); await sleep(400);
console.log("after tapping run button: pressed =", await pressed());
await shot("run_button_on");
await push(0.6, "joy60_with_toggle");
console.log("ERRORS:", errors.length);
ws.close(); chrome.kill();
