import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const [url, prefix, mode = "desk"] = process.argv.slice(2);
const port = 9300 + Math.floor(Math.random() * 500);
const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--hide-scrollbars", `--remote-debugging-port=${port}`, "--user-data-dir=/tmp/rv5-" + port, "about:blank"], { stdio: "ignore" });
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
const ev = async (e) => { const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true }); return r.result?.exceptionDetails ? "EVALERR " + (r.result.exceptionDetails.exception?.description || "") : r.result?.result?.value; };
const shot = async (n) => { const s = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`/workspace/alam-al-ahruf-shots/${prefix}_${n}.png`, Buffer.from(s.result.data, "base64")); };
await send("Runtime.enable"); await send("Page.enable");
const touch = mode === "touch";
await send("Emulation.setDeviceMetricsOverride", touch ? { width: 1024, height: 600, deviceScaleFactor: 1, mobile: true } : { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
if (touch) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
await send("Page.addScriptToEvaluateOnNewDocument", { source: `
if (location.hash.includes("desk")) { const mm = window.matchMedia.bind(window); window.matchMedia = (q) => { const r = mm(q); const fake = (m) => ({ matches: m, media: q, onchange: null, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){}, dispatchEvent(){return false} }); if (q.includes("pointer: fine") || q.includes("hover: hover")) return fake(true); return r; }; }
` });
async function fresh() {
  await send("Page.navigate", { url: "about:blank" }); await sleep(200);
  await send("Network.clearBrowserCookies");
  await send("Page.navigate", { url: url + (touch ? "" : "#desk") }); await sleep(1200);
  await ev("try{localStorage.clear()}catch(e){}; window.name=''; document.cookie.split(';').forEach(c=>{document.cookie=c.split('=')[0].trim()+'=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/'})");
  await send("Page.navigate", { url: url + (touch ? "" : "#desk") }); await sleep(3500);
  await ev("[...document.querySelectorAll('button')].find(b=>b.textContent.includes('الْعَبْ'))?.click()"); await sleep(1000);
}
const dbg = async () => JSON.parse(await ev("JSON.stringify(window.__swApi.dbg())"));
const kd = (code, vk, mods = 0, key = code) => send("Input.dispatchKeyEvent", { type: "rawKeyDown", code, key, windowsVirtualKeyCode: vk, modifiers: mods });
const ku = (code, vk, mods = 0, key = code) => send("Input.dispatchKeyEvent", { type: "keyUp", code, key, windowsVirtualKeyCode: vk, modifiers: mods });
const tapKey = async (code, vk) => { await kd(code, vk); await ku(code, vk); await sleep(250); };
const btnPos = async () => JSON.parse(await ev("(()=>{const b=document.querySelector('button[aria-label=\"اركض\"]'); const r=b.getBoundingClientRect(); return JSON.stringify({x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2)})})()"));
const mouseClick = async () => { const p = await btnPos(); await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y }); await send("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", buttons: 1, clickCount: 1 }); await sleep(60); await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", buttons: 0, clickCount: 1 }); await sleep(250); };
const touchTap = async () => { const p = await btnPos(); await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: p.x, y: p.y }] }); await sleep(60); await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(250); };
const uiOn = async () => (await ev("document.querySelector('button[aria-label=\"اركض\"]').getAttribute('aria-pressed')")) === "true";
// walk right with D for ms, return speed (units/s), whether running (engine), button highlight
async function walk(ms = 600) {
  await kd("KeyD", 68); await sleep(150);
  const a = await dbg(); const t0 = Date.now(); await sleep(ms); const b = await dbg();
  await ku("KeyD", 68); await sleep(300);
  const sp = Math.hypot(b.x - a.x, b.z - a.z) / ((Date.now() - t0) / 1000);
  return { sp: +sp.toFixed(2), run: b.run, tog: b.runToggle, ui: await uiOn() };
}

const st = async () => { const d = await dbg(); return { run: d.run, tog: d.runToggle, shift: d.shiftHeld, joy: d.joyRun, ui: await uiOn(), x: d.x, z: d.z }; };
const fmt = (s) => `running=${s.run} toggle=${s.tog} shift=${s.shift} joy=${s.joy} highlight=${s.ui}`;
let fails = 0;
function chk(label, s, exp) {
  const ok = s.run === exp.run && s.ui === exp.ui;
  if (!ok) fails++;
  console.log(`  ${label}: ${fmt(s)}  expect running=${exp.run} highlight=${exp.ui} ${ok ? "OK" : "FAIL"}`);
}
// hold D, sample state while moving
async function holdD(on) { if (on) await kd("KeyD", 68); else await ku("KeyD", 68); await sleep(350); }

if (!touch) {
  console.log("=== 1) mouse click on run button while holding D (desktop)");
  await fresh(); await holdD(true);
  chk("start", await st(), { run: false, ui: false });
  for (let i = 1; i <= 4; i++) { await mouseClick(); chk(`click ${i}`, await st(), { run: i % 2 === 1, ui: i % 2 === 1 }); }
  await shot("1_mouse_clicks"); await holdD(false);

  console.log("=== 2) R key while holding D");
  await fresh(); await holdD(true);
  for (let i = 1; i <= 4; i++) { await tapKey("KeyR", 82); chk(`R ${i}`, await st(), { run: i % 2 === 1, ui: i % 2 === 1 }); }
  await holdD(false);

  console.log("=== 3) click while standing, walk, stop, walk again (toggle must stay on), stop, click to turn off");
  await fresh(); await mouseClick();
  console.log("  standing after click:", fmt(await st()));
  await holdD(true); chk("walk", await st(), { run: true, ui: true });
  await holdD(false); console.log("  stopped:", fmt(await st()));
  await holdD(true); chk("walk again after a stop", await st(), { run: true, ui: true });
  await holdD(false);
  await mouseClick(); console.log("  standing after 2nd click:", fmt(await st()));
  await holdD(true); chk("walk after 2nd click", await st(), { run: false, ui: false });
  await holdD(false);
  console.log("=== 3b) stop, click on, walk, stop, click off  (the old stop-clears-toggle trap)");
  await fresh();
  await mouseClick(); await holdD(true); chk("click 1 then walk", await st(), { run: true, ui: true }); await holdD(false);
  await mouseClick(); await holdD(true); chk("click 2 then walk", await st(), { run: false, ui: false }); await holdD(false);
  await mouseClick(); await holdD(true); chk("click 3 then walk", await st(), { run: true, ui: true }); await holdD(false);

  console.log("=== 4) Shift hold/release while holding D");
  await fresh(); await holdD(true);
  await kd("ShiftLeft", 16, 8, "Shift"); await sleep(250); chk("Shift held", await st(), { run: true, ui: false });
  await ku("ShiftLeft", 16, 0, "Shift"); await sleep(250); chk("Shift released", await st(), { run: false, ui: false });
  await mouseClick(); await kd("ShiftLeft", 16, 8, "Shift"); await sleep(200); await ku("ShiftLeft", 16, 0, "Shift"); await sleep(250);
  chk("toggle on + Shift tapped", await st(), { run: true, ui: true });
  await mouseClick(); chk("toggle off", await st(), { run: false, ui: false });
  await holdD(false);

  console.log("=== 5) Shift held, Alt unlock, Shift keyup lost");
  await fresh(); await holdD(true);
  await kd("ShiftLeft", 16, 8, "Shift"); await sleep(250); chk("Shift held", await st(), { run: true, ui: false });
  await kd("AltLeft", 18, 9, "Alt"); await ku("AltLeft", 18, 8, "Alt"); await sleep(400);
  console.log("  right after Alt (Shift still physically held in this sim):", fmt(await st()));
  // Shift is released but its keyup never arrives; the next D auto-repeat carries no Shift modifier
  await ku("KeyD", 68); await kd("KeyD", 68, 0); await sleep(350);
  chk("after Alt + Shift released, keyup lost", await st(), { run: false, ui: false });
  await holdD(false);
  console.log("=== 5b) Shift keyup lost, then window blur");
  await fresh(); await holdD(true);
  await kd("ShiftLeft", 16, 8, "Shift"); await sleep(250);
  await ev("window.dispatchEvent(new Event('blur'))"); await sleep(300);
  await kd("KeyD", 68, 0); await sleep(350);
  chk("after blur", await st(), { run: false, ui: false });
  await holdD(false);

  console.log("=== 6) double-tap W");
  await fresh(); await tapKey("KeyW", 87); await tapKey("KeyW", 87);
  console.log("  after double-tap W:", fmt(await st()));

  console.log("=== 7) toggle off while joystick held past 90%");
  await fresh();
  const jp = JSON.parse(await ev("(()=>{const b=document.querySelector('button[aria-label=\"اركض\"]').getBoundingClientRect(); return JSON.stringify({w:innerWidth,h:innerHeight})})()"));
  // joystick is bottom-left
  const jc = JSON.parse(await ev("(()=>{const k=document.querySelector('div[style*=\"border-radius\"]'); const all=[...document.querySelectorAll('div')].filter(d=>{const r=d.getBoundingClientRect(); return r.width>90&&r.width<170&&Math.abs(r.width-r.height)<3&&r.left<200&&r.bottom>innerHeight-200&&getComputedStyle(d).borderRadius.includes('50%')}); const r=(all[0]||document.body).getBoundingClientRect(); return JSON.stringify({x:Math.round(r.left+r.width/2),y:Math.round(r.top+r.height/2),w:r.width,n:all.length})})()"));
  console.log("  joystick centre:", JSON.stringify(jc));
  const jx = jc.x, jy = jc.y;
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: jx, y: jy }] });
  await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: jx + 68, y: jy }] });
  await sleep(450);
  chk("joystick full right", await st(), { run: true, ui: true });
  await tapKey("KeyR", 82); chk("R while joystick full", await st(), { run: true, ui: true });
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(450);
  chk("joystick released (R turned toggle ON)", await st(), { run: false, ui: true });
  await tapKey("KeyR", 82); chk("R again (toggle off)", await st(), { run: false, ui: false });
  // toggle on, joystick full, button click turns toggle off; joystick still auto-runs while held
  await mouseClick(); chk("click: toggle on", await st(), { run: false, ui: true });
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: jx, y: jy }] });
  await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: jx + 68, y: jy }] });
  await sleep(450); chk("joystick full again", await st(), { run: true, ui: true });
  await mouseClick(); chk("click while joystick full: toggle off", await st(), { run: true, ui: false });
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(450);
  chk("joystick released: not running", await st(), { run: false, ui: false });
} else {
  console.log("=== T) touch tap on run button while holding D");
  await fresh(); await holdD(true);
  chk("start", await st(), { run: false, ui: false });
  for (let i = 1; i <= 4; i++) { await touchTap(); chk(`tap ${i}`, await st(), { run: i % 2 === 1, ui: i % 2 === 1 }); }
  await shot("T_touch_taps"); await holdD(false);
}
console.log("FAILS:", fails, "ERRORS:", errors.length); errors.forEach((e) => console.log("  ", e));
ws.close(); chrome.kill();
