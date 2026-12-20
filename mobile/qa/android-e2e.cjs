// Screen coverage on the isolated QA package. The serial must be 5554, 5556 or 5558.
// Usage: node mobile/qa/android-e2e.cjs 5554 teacher
const { adb, sleep, nodes, tapBox, swipe } = require("./android-driver.cjs");
const role = process.argv[3];
const screens = {
  teacher: [
    ["My Classes", "My classes", true], ["Students", "My students", true],
    ["Student reports", "Student reports", true], ["Attendance", "Attendance", true],
    ["Homework", "Homework", false], ["Exams", "Exams", false], ["Results", "Results", false],
    ["Leave Requests", "Leave requests", false], ["Calendar", "Calendar", false],
    ["Notices", "Notices", false], ["Profile", "My profile", false]
  ],
  parent: [
    ["Overview", "Overview", true], ["Attendance", "Attendance", true],
    ["Homework", "Homework", true], ["Schedule", "Timetable", true],
    ["Results", "Results", false], ["Fees", "School fees", false],
    ["Leave", "Leave requests", false], ["Notices", "Notices", false]
  ],
  admin: [
    ["Fees", "School fees", true], ["Attendance", "Attendance", true],
    ["Students", "Students", true], ["Classes", "Classes", true],
    ["Calendar", "Calendar", false], ["Teachers", "Teachers", false],
    ["Student reports", "Student reports", false], ["Approvals", "Approvals", false],
    ["Notices", "Notices", false]
  ],
  it: [
    ["Teachers", "Teachers", true], ["Students", "Students", true],
    ["Attendance", "Attendance", true], ["Approvals", "Approvals", true]
  ]
};
const match = (n, label) => n.text === label || n.desc === label;
async function click(n) { tapBox(n.box); await sleep(700); }
async function navigate(label, primary) {
  let ns = await nodes();
  if (primary) {
    const tab = ns.find(n => n.clickable && n.desc === label && n.box[1] > 530);
    if (!tab) throw Error("Missing tab " + label);
    return click(tab);
  }
  const more = ns.find(n => n.clickable && n.desc === "More sections");
  if (!more) throw Error("Missing More sections");
  await click(more);
  for (let i = 0; i < 5; i++) {
    ns = await nodes();
    const option = ns.find(n => n.text === label && n.box[1] > 145);
    if (option) return click(option);
    swipe(); await sleep(600);
  }
  throw Error("Missing menu option " + label);
}
async function main() {
  if (!screens[role]) throw Error("Choose teacher, parent, admin or it.");
  adb("shell", "am", "force-stop", "app.tauheed.school.mobile.qa");
  adb("shell", "am", "start", "-n", "app.tauheed.school.mobile.qa/app.tauheed.school.mobile.MainActivity");
  await sleep(4500);
  let pass = 0, fail = 0;
  for (const [label, title, primary] of screens[role]) {
    try {
      await navigate(label, primary);
      const ns = await nodes();
      if (!ns.some(n => n.text === title)) throw Error("Heading absent. Visible: " + ns.filter(n => n.text && n.box[1] < 550).map(n => n.text).slice(0, 18).join(" | "));
      if (!ns.some(n => n.desc === "Account settings")) throw Error("Account header missing");
      pass++; console.log("PASS " + role + " / " + label);
    } catch (e) {
      fail++; console.error("FAIL " + role + " / " + label + " " + e.message);
      // Recover from an open menu or a stale screen before continuing.
      adb("shell", "am", "force-stop", "app.tauheed.school.mobile.qa");
      adb("shell", "am", "start", "-n", "app.tauheed.school.mobile.qa/app.tauheed.school.mobile.MainActivity");
      await sleep(4000);
    }
  }
  console.log("Android " + role + ": " + pass + " passed, " + fail + " failed.");
  if (fail) process.exitCode = 1;
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
