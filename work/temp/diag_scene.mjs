import { readFileSync } from "fs";
const matSrc = readFileSync("src/scenes/materials.js", "utf8");
for (const f of ["pingjiang.js", "xiangmen.js", "jinjihu.js", "corridorCity.js"]) {
  const s = readFileSync("src/scenes/" + f, "utf8");
  const used = [...new Set([...s.matchAll(/materials\.([a-zA-Z0-9_]+)/g)].map((m) => m[1]))];
  const missing = used.filter((k) => !new RegExp("\\b" + k + "\\s*:").test(matSrc) && k !== "ramp" && k !== "updateForTime");
  console.log(f, "missing:", missing);
}
