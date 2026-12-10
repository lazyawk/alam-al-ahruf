// builds site/ from src/game.canvas.tsx (canvas-kit source) -> standalone static bundle (no kit at runtime)
import { build } from "esbuild";
import fs from "node:fs";
const src = fs.readFileSync("src/game.canvas.tsx", "utf8");
const head = `import { useState, useEffect, useRef } from "react";
import type { CSSProperties, PointerEvent, ChangeEvent, ReactNode } from "react";
const useGrokTheme = () => ({ font: { family: '"Noto Naskh Arabic","Noto Sans Arabic","Segoe UI",Tahoma,"Droid Arabic Naskh",system-ui,sans-serif' } });
`;
const body = src.split("\n").slice(2).join("\n"); // drop the two grok/canvas import lines
if (!/^import/.test(src)) throw new Error("unexpected source");
fs.writeFileSync("src/game.tsx", head + body);
fs.writeFileSync("src/main.tsx", `import { createRoot } from "react-dom/client";
import { createElement } from "react";
import App from "./game";
createRoot(document.getElementById("root")!).render(createElement(App));
if ("serviceWorker" in navigator && location.protocol === "https:") window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
`);
await build({ entryPoints: ["src/main.tsx"], bundle: true, minify: true, outfile: "site/game.js", format: "iife", jsx: "automatic", target: ["es2020"], define: { "process.env.NODE_ENV": '"production"' }, logLevel: "info" });
