// Android React Native rejects the web-only accessibilityRole="status" at runtime.
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../src");
const failures = [];
function visit(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) visit(file);
    else if (/\.[jt]sx?$/.test(entry.name)) {
      const source = fs.readFileSync(file, "utf8");
      if (/accessibilityRole\s*=\s*["']status["']/.test(source)) failures.push(path.relative(root, file));
    }
  }
}
visit(root);
if (failures.length) {
  console.error('Use accessibilityLiveRegion="polite" for status messages:', failures.join(", "));
  process.exitCode = 1;
} else console.log("Android status accessibility checks passed.");
