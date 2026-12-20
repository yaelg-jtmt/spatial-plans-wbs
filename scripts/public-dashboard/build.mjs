import { cpSync, mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";

const root = process.cwd();
const out = resolve(root, "dist-public");

if (existsSync(out)) {
  console.error("dist-public already exists. No files changed.");
  process.exit(1);
}

const copy = (from, to) => {
  cpSync(resolve(root, from), join(out, to), { recursive: true });
};

mkdirSync(out, { recursive: true });

copy("public/dashboard/index.html", "dashboard/index.html");
copy("public/data/layers", "data/layers");
copy("public/data/sections", "data/sections");

const htmlPath = join(out, "dashboard/index.html");
let html = readFileSync(htmlPath, "utf8");

html = html.replace(
  /<script\s+src=["']config\.js["']><\/script>/g,
  "<script>window.DASHBOARD_CONFIG = {};</script>"
);

html = html.replace(
  /<script\s+src=["']bridge\.js["']><\/script>/g,
  ""
);

if (!html.includes(" initRemote();")) throw new Error("Remote initialization not found");
html = html.replace(" initRemote();", " /* Public dashboard: remote connection disabled */");

html = html.replace("BASEMAPS['CARTO Positron'].addTo(map);", "BASEMAPS['Esri Light Gray'].addTo(map);");
writeFileSync(htmlPath, html);

console.log("PUBLIC_BUILD_OK");
console.log("Output: dist-public");
console.log("Local test only. Not approved for publication.");
