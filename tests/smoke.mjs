import { existsSync, readFileSync } from "node:fs";

const requiredFiles = [
  "index.html",
  "styles.css",
  "app.js",
  "sw.js",
  "manifest.webmanifest",
  "assets/icon.svg",
  "assets/trains/hayabusa.webp",
  "assets/trains/doctor-yellow-v2.webp",
  "assets/trains/komachi.webp",
];

for (const file of requiredFiles) {
  if (!existsSync(file)) throw new Error(`Missing required file: ${file}`);
}

const html = readFileSync("index.html", "utf8");
const app = readFileSync("app.js", "utf8");
const worker = readFileSync("sw.js", "utf8");
const manifest = JSON.parse(readFileSync("manifest.webmanifest", "utf8"));

for (const train of ["hayabusa.webp", "doctor-yellow-v2.webp", "komachi.webp"]) {
  if (!app.includes(train) || !worker.includes(train)) throw new Error(`Train asset is not wired into app and cache: ${train}`);
}

for (const kana of ["あ", "い", "う", "え", "お"]) {
  if (!app.includes(`kana: "${kana}"`)) throw new Error(`Missing learning content: ${kana}`);
}

if (!html.includes('lang="ja"')) throw new Error("Japanese document language is missing");
if (manifest.display !== "standalone" || manifest.orientation !== "portrait") throw new Error("PWA display settings are invalid");

console.log("Smoke checks passed: files, あいうえお content, train assets, and PWA settings.");
