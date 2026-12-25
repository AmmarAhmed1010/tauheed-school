// Android UI Automator helper for the separate app.tauheed.school.mobile.qa build.
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const adbPath = process.env.QA_ADB || path.join(process.env.LOCALAPPDATA || "", "Temp", "tauheed-android-tools", "sdk", "platform-tools", "adb.exe");
const serial = String(process.argv[2] || "5554").replace(/^emulator-/, "");
if (!["5554", "5556", "5558"].includes(serial)) throw Error("Use one of the three QA emulators.");
function adb(...args) { return execFileSync(adbPath, ["-s", "emulator-" + serial, ...args], { encoding: "utf8", timeout: 30000, maxBuffer: 12_000_000 }).trim(); }
function assertQaForeground() {
  const activity = adb("shell", "dumpsys", "activity", "activities").split(/\r?\n/).find(line => line.includes("topResumedActivity="));
  if (!activity?.includes("app.tauheed.school.mobile.qa/")) throw Error("The isolated QA app is not in the foreground.");
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function decode(value) {
  return value.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
}
async function nodes() {
  assertQaForeground();
  adb("shell", "uiautomator", "dump", "/sdcard/tauheed-qa.xml");
  const xml = adb("shell", "cat", "/sdcard/tauheed-qa.xml");
  return [...xml.matchAll(/<node\b([^>]*?)>/g)].map(match => {
    const a = Object.fromEntries([...match[1].matchAll(/([\w-]+)="([^"]*)"/g)].map(m => [m[1], decode(m[2])]));
    const b = a.bounds?.match(/\[(\d+),(\d+)\]\[(\d+),(\d+)\]/);
    return { text: a.text || "", desc: a["content-desc"] || "", cls: a.class?.split(".").pop(),
      clickable: a.clickable === "true", enabled: a.enabled === "true",
      box: b ? [+b[1], +b[2], +b[3], +b[4]] : null };
  }).filter(n => n.box && n.box[2] > n.box[0] && n.box[3] > n.box[1]);
}
function tapBox(box) { assertQaForeground(); adb("shell", "input", "tap", String(Math.round((box[0] + box[2]) / 2)), String(Math.round((box[1] + box[3]) / 2))); }
async function find(label, nth = 0) {
  const ns = await nodes();
  const exact = ns.filter(n => n.text === label || n.desc === label)
    .sort((a, b) => Number(b.clickable && b.desc === label) - Number(a.clickable && a.desc === label));
  if (!exact[nth]) throw Error("Missing " + label + ". Visible: " + ns.filter(n => n.text || n.desc).map(n => n.text || n.desc).join(" | "));
  return exact[nth];
}
async function tap(label, nth = 0) { tapBox((await find(label, nth)).box); await sleep(650); }
function input(value) {
  assertQaForeground();
  const safe = String(value).replace(/ /g, "%s").replace(/'/g, "'\\''");
  adb("shell", "input", "text", "'" + safe + "'");
}
function swipe(direction = "up") {
  assertQaForeground();
  const coords = direction === "up" ? ["160", "535", "160", "210"] : ["160", "210", "160", "535"];
  adb("shell", "input", "swipe", ...coords, "480");
}
async function list() {
  const ns = await nodes();
  console.log(ns.filter(n => n.text || n.desc || (n.clickable && n.enabled))
    .map(n => [n.cls, n.text ? "text=" + n.text : "", n.desc ? "desc=" + n.desc : "", n.clickable ? "click" : "", n.box.join(",")].filter(Boolean).join(" ")).join("\n"));
}
async function main() {
  const [action = "list", ...args] = process.argv.slice(3);
  if (action === "list") return list();
  if (action === "tap") return tap(args[0], +(args[1] || 0));
  if (action === "text") return input(args[0]);
  if (action === "login") {
    await tap("Mobile number or email"); input(args[0]);
    adb("shell", "input", "swipe", "160", "310", "160", "85", "500"); await sleep(700);
    await tap("Password"); input("QaSchool123456!");
    adb("shell", "input", "keyevent", "66"); await sleep(3000); return list();
  }
  if (action === "back") { assertQaForeground(); return adb("shell", "input", "keyevent", "4"); }
  if (action === "up" || action === "down") return swipe(action);
  if (action === "xy") { assertQaForeground(); return adb("shell", "input", "tap", args[0], args[1]); }
  throw Error("Unknown action");
}
if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
module.exports = { adb, sleep, nodes, find, tap, tapBox, input, swipe, list };
