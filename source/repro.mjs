import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/rp-" + port, "about:blank"], { stdio: "ignore" });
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
await send("Page.navigate", { url }); await sleep(4000);
const dbg = async () => JSON.parse(await ev("JSON.stringify(window.__swApi.dbg())"));
const kd = (code, vk) => send("Input.dispatchKeyEvent", { type: "rawKeyDown", code, key: code, windowsVirtualKeyCode: vk });
const ku = (code, vk) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key: code, windowsVirtualKeyCode: vk });
const tap = async (code, vk) => { await kd(code, vk); await ku(code, vk); await sleep(400); };
await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1000);
const d0 = await dbg(); console.log("start", JSON.stringify({ show: d0.show, paused: d0.paused }));
// complete quest 0 (book)
await ev("window.__swApi.dbgComplete()"); await sleep(3500);
console.log("after complete + 3.5s (celebrate card shown):", JSON.stringify((await dbg()).show));
await shot("1_celebrate");
// open menu with M while celebrate card is up
await tap("KeyM", 77);
console.log("after M:", JSON.stringify({ show: (await dbg()).show, menu: await ev("[...document.querySelectorAll('div')].some(d=>d.children.length===0&&d.textContent.includes('اسْتِرَاحَة'))") }));
// close menu with M
await tap("KeyM", 77); await sleep(1500);
const d1 = await dbg(); console.log("after closing menu:", JSON.stringify({ show: d1.show, paused: d1.paused, x: d1.x.toFixed(1), z: d1.z.toFixed(1), tgt: d1.tgt.map((v) => +v.toFixed(1)) }));
await shot("2_after_menu_close");
// try to move
await kd("KeyD", 68); const a = await dbg(); await sleep(1000); const b = await dbg(); await ku("KeyD", 68);
console.log("move attempt: moved", Math.hypot(b.x - a.x, b.z - a.z).toFixed(2));
console.log("ERRORS:", errors.length); errors.forEach((e) => console.log("  ", e));
ws.close(); chrome.kill();
