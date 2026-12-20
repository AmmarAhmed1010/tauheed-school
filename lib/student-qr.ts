import { toQR } from "toqr";

// The code contains an opaque record reference only. Access to records still requires sign-in.
export function studentQr(id: string) {
  const payload = `tauheed:student:v1:${id}`;
  const modules = toQR(payload, 0);
  const size = Math.sqrt(modules.length);
  const quiet = 4;
  const paths: string[] = [];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (modules[y * size + x]) paths.push(`M${x + quiet} ${y + quiet}h1v1h-1z`);
    }
  }
  return { payload, modules, size, quiet, dimension: size + quiet * 2, path: paths.join("") };
}
