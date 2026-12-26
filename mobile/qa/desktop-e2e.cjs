// Real Chromium against the isolated Next server. No browser extensions or live school access.
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const origin = "http://127.0.0.1:3102";
const chrome = process.env.QA_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "tauheed-qa-chrome-"));
const processChrome = spawn(chrome, ["--headless=new", "--disable-gpu", "--no-first-run",
  "--window-size=1280,900",
  "--disable-background-networking", "--disable-extensions", "--remote-debugging-port=0",
  "--user-data-dir=" + profile, "about:blank"], { windowsHide: true, stdio: "ignore" });
async function main() {
  let port;
  for (let i = 0; i < 100; i++) {
    try { port = Number(fs.readFileSync(path.join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]); break; }
    catch { await sleep(200); }
  }
  if (!port) throw Error("Chromium debugging port unavailable.");
  const target = await (await fetch("http://127.0.0.1:" + port + "/json/new?" + encodeURIComponent(origin + "/?desktop-preview=1"), { method: "PUT" })).json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  const pending = new Map(); let seq = 0;
  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? reject(Error(msg.error.message)) : resolve(msg.result);
    }
  };
  function cdp(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++seq; pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const r = await cdp("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  async function waitFor(expression, timeout = 30000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await evaluate(expression)) return; await sleep(250); }
    throw Error("Timed out: " + expression + " | " + (await evaluate("document.body.innerText")).slice(0, 500));
  }
  async function click(text) {
    const label = JSON.stringify(text);
    const expression = "Array.from(document.querySelectorAll('button,a')).find(e=>e.textContent.trim()===" + label +
      " && e.getBoundingClientRect().width && !e.disabled)";
    await waitFor("!!(" + expression + ")");
    await evaluate("(" + expression + ").click()");
  }
  async function fill(selector, value) {
    const sel = JSON.stringify(selector), val = JSON.stringify(value);
    await waitFor("!!document.querySelector(" + sel + ")");
    await evaluate("(()=>{const e=document.querySelector(" + sel + "); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(e," + val + ");e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));})()");
  }
  async function clickSelector(selector) {
    const sel = JSON.stringify(selector);
    await waitFor("!!document.querySelector(" + sel + ")");
    await evaluate("document.querySelector(" + sel + ").click()");
  }
  async function login(role) {
    await waitFor("!!document.querySelector('input[type=password]')");
    await fill("#school-email", role.toLowerCase() + "@qa.invalid");
    await fill("input[type=password]", "QaSchool123456!");
    await click("Sign in");
    await waitFor("!!document.querySelector('.topbar, .parent-header')");
  }
  async function logout() {
    if (await evaluate("!!document.querySelector('[aria-label=\"Sign out\"]')")) await clickSelector('[aria-label="Sign out"]');
    else await click("Sign out");
    await waitFor("!!document.querySelector('input[type=password]')");
  }
  // Sections open from the home cards; Back returns to them.
  async function section(label) {
    const card = "[...document.querySelectorAll('.workspace-card')].find(e=>e.querySelector('strong')?.textContent.trim()===" + JSON.stringify(label) + ")";
    if (!(await evaluate("!!(" + card + ")"))) {
      await evaluate("([...document.querySelectorAll('button')].find(e=>/^Back to (home|overview)$/.test(e.textContent.trim()))||document.querySelector('[aria-label=\"Go to home\"]')).click()");
      await waitFor("!!(" + card + ")");
    }
    await evaluate("(" + card + ").click()");
    await sleep(650);
    await waitFor("!document.querySelector('[role=alert]')");
  }
  try {
    await waitFor("location.origin===" + JSON.stringify(origin) + " && document.readyState==='complete' && document.body.innerText.length>20");
    if (process.argv.includes("--inspect")) {
      await sleep(2500);
      console.log(await evaluate("JSON.stringify({text:document.body.innerText.slice(0,4000),inputs:[...document.querySelectorAll('input')].map(e=>({type:e.type,placeholder:e.placeholder,name:e.name})),buttons:[...document.querySelectorAll('button')].map(e=>e.innerText).filter(Boolean).slice(0,25)})"));
      return;
    }
    await login("management");
    await waitFor("document.body.innerText.includes('Amina QA')");
    console.log("PASS desktop admin sign-in and display name");
    if (process.argv.includes("--inspect-admin")) {
      await sleep(2500);
      console.log(await evaluate("JSON.stringify({text:document.body.innerText.slice(0,5000),buttons:[...document.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().width).map(e=>e.innerText||e.getAttribute('aria-label')).filter(Boolean).slice(0,60),inputs:[...document.querySelectorAll('input')].map(e=>({type:e.type,placeholder:e.placeholder}))})"));
      return;
    }
    let passed = 1, failed = 0;
    async function check(name, fn) {
      try { await fn(); passed++; console.log("PASS desktop " + name); }
      catch (e) { failed++; console.error("FAIL desktop " + name + " " + e.message); }
    }
    for (const label of ["Fees", "Attendance", "Students", "Classes", "Calendar", "Teachers",
      "Student reports", "Approvals", "Notices", "Results", "Exams", "Library", "Expenses"]) {
      await check("admin / " + label, () => section(label));
    }
    await check("admin attendance save", async () => {
      await section("Attendance");
      await fill('input[placeholder="Search class name or ID"]', "Grade 6A");
      await clickSelector(".records-picker-options li button");
      await click("Open register");
      await clickSelector('[aria-label="Excused for Sara Ahmed"]');
      await click("Save register");
      await waitFor("document.body.innerText.includes('Saved register')");
      const saved = await evaluate("fetch('/api/school/data').then(r=>r.json()).then(d=>d.data.registers.find(r=>r.classId==='c1').marks.s1)");
      assert.equal(saved, "Excused");
    });
    await check("admin student search and detail", async () => {
      await section("Students");
      await fill('input[type=search]', "Sara");
      await waitFor("!!document.querySelector('.records-result-card')");
      await evaluate("document.querySelector('.records-result-card').click()");
      await waitFor("document.body.innerText.includes('Sara Ahmed') && !!document.querySelector('dialog[open]')");
    });
    await check("teacher sign-in and sections", async () => {
      // A dialog may be open from the previous search.
      await evaluate("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
      await sleep(350);
      await logout(); await login("teacher");
      await waitFor("document.body.innerText.includes('Ayesha QA')");
    });
    for (const label of ["My classes", "My students", "Student reports", "Attendance", "Homework",
      "Exams", "Results", "Leave requests", "Calendar", "Notices", "My profile", "Reports", "Books", "Request management"]) {
      await check("teacher / " + label, () => section(label));
    }
    await check("IT sign-in", async () => {
      await logout(); await login("it");
      await waitFor("document.body.innerText.includes('Imran QA')");
    });
    for (const label of ["Students", "Attendance", "Teachers", "Approvals"]) {
      await check("IT / " + label, () => section(label));
    }
    await check("parent sign-in", async () => {
      await logout(); await login("parent");
      await waitFor("document.body.innerText.includes('Sana QA')");
    });
    for (const label of ["Attendance", "Homework", "Timetable", "Results", "Fees", "Leave", "Books", "Notices", "Overview"]) {
      await check("parent / " + label, () => section(label));
    }
    console.log("Desktop UI: " + passed + " passed, " + failed + " failed.");
    if (failed) process.exitCode = 1;
  } finally { ws.close(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; }).finally(() => processChrome.kill());
