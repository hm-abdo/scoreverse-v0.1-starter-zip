// Packs everything into one HTML file that opens with a double click, also without internet.
import { build } from "esbuild";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";

const from = path => new URL(path, import.meta.url);
const pdfjs = "node_modules/pdfjs-dist/";
const base64 = async path => (await readFile(from(path))).toString("base64");

const pack = options => build({
  bundle: true, minify: true, format: "iife", platform: "browser", target: ["chrome120", "safari17", "firefox121"],
  external: ["fs", "path", "crypto", "node:fs", "node:path", "node:crypto"],
  charset: "utf8", legalComments: "eof", write: false, ...options,
});

const embedded = {
  name: "embedded",
  setup(build) {
    build.onResolve({ filter: /^embedded:/ }, ({ path }) => ({ path, namespace: "embedded" }));
    build.onLoad({ filter: /.*/, namespace: "embedded" }, async ({ path }) => {
      if (path === "embedded:pdf-worker") {
        // As a classic script: a page opened from disk may not start a module worker.
        const { outputFiles: [worker] } = await pack({
          entryPoints: [from(`${pdfjs}legacy/build/pdf.worker.min.mjs`).pathname],
          define: { "import.meta.url": '"file:///"' },
        });
        return { contents: worker.text, loader: "text" };
      }
      if (path === "embedded:sqlite") return { contents: await readFile(from("node_modules/sql.js/dist/sql-wasm.wasm")), loader: "binary" };
      const fonts = (await readdir(from(`${pdfjs}standard_fonts`))).filter(name => /\.(pfb|ttf)$/.test(name));
      const files = [...fonts.map(name => `standard_fonts/${name}`), "wasm/jbig2.wasm", "wasm/openjpeg.wasm", "wasm/qcms_bg.wasm"];
      const entries = await Promise.all(files.map(async file => [file.split("/").pop(), await base64(pdfjs + file)]));
      return {
        contents: `const files = ${JSON.stringify(Object.fromEntries(entries))};
          export const bytes = name => files[name] && Uint8Array.from(atob(files[name]), c => c.charCodeAt(0));`,
      };
    });
  },
};

const { outputFiles: [script] } = await pack({ entryPoints: [from("src/app.js").pathname], plugins: [embedded] });
const licences = ["sql.js/LICENSE", "pdfjs-dist/LICENSE"].map(path => `node_modules/${path}`);
for (const folder of ["standard_fonts", "wasm"]) {
  for (const name of await readdir(from(pdfjs + folder))) if (name.startsWith("LICENSE")) licences.push(`${pdfjs}${folder}/${name}`);
}
const page = await readFile(from("src/index.html"), "utf8");
const parts = {
  STYLE: await readFile(from("src/style.css"), "utf8"),
  ICON: `data:image/png;base64,${await base64("src/icon.png")}`,
  LICENCES: (await Promise.all(licences.map(async path => `${path.slice(13)}\n\n${await readFile(from(path), "utf8")}`))).join("\n\n"),
  // The browser must not take text inside the script for the end of it.
  SCRIPT: script.text.replace(/<\/script/gi, "<\\/script").replace(/<!--/g, "<\\!--"),
};
await mkdir(from("dist"), { recursive: true });
const html = page.replace(/%(STYLE|ICON|LICENCES|SCRIPT)%/g, (_, name) => parts[name]);
await writeFile(from("dist/scoreverse.html"), html);
console.log(`dist/scoreverse.html, ${(html.length / 1e6).toFixed(1)} MB`);
