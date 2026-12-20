import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const project = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cargoBin = join(process.env.CARGO_HOME || join(homedir(), ".cargo"), "bin");
const env = { ...process.env };
const pathKey = Object.keys(env).find(key => key.toUpperCase() === "PATH");
const existingPath = pathKey ? env[pathKey] : "";
// Windows environment keys are case-insensitive; avoid passing duplicate PATH keys.
for (const key of Object.keys(env)) {
  if (key !== "PATH" && key.toUpperCase() === "PATH") delete env[key];
}
env.PATH = existsSync(cargoBin) ? `${cargoBin}${delimiter}${existingPath}` : existingPath;
const child = spawn(process.execPath, [join(project, "node_modules", "@tauri-apps", "cli", "tauri.js"), ...process.argv.slice(2)], {
  cwd: project,
  env,
  stdio: "inherit",
});
child.on("error", error => { console.error(error.message); process.exitCode = 1; });
child.on("exit", code => { process.exitCode = code ?? 1; });
