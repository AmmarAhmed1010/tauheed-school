import test from "node:test";
import assert from "node:assert/strict";

test("browser spreadsheet bundle writes and reads marks", async () => {
  const { default: Excel } = await import("exceljs/dist/exceljs.min.js");
  const workbook = new Excel.Workbook();
  workbook.addWorksheet("Marks").addRow(["Student", 42]);
  const bytes = await workbook.xlsx.writeBuffer();
  const restored = new Excel.Workbook();
  await restored.xlsx.load(bytes);
  assert.equal(restored.getWorksheet("Marks").getCell("B1").value, 42);
});
