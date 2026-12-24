// PDF.js, set up to work from a single file without any network.
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.min.mjs";
import workerSource from "embedded:pdf-worker";
import { bytes as embedded } from "embedded:pdf-data";

let workerURL;
const newWorker = () => new Worker(workerURL ??= URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" })));
const ports = new WeakMap();
let previewWorker;

/** Fonts and image decoders that PDF.js would otherwise download. */
class EmbeddedData {
  async fetch({ filename }) {
    const bytes = embedded(filename);
    if (!bytes) throw new Error(`Not included: ${filename}`);
    return bytes;
  }
}

/**
 * A PDF gets a worker of its own. In a shared one, closing a PDF while its image decoder is still
 * loading leaves the next PDF waiting for that decoder forever. Previews are drawn to the end, one after
 * another, so they can share one; that is faster, and Firefox can crash when a page is left while a
 * worker starts.
 */
export async function openPDF(blob, { isPreview = false } = {}) {
  const port = isPreview ? null : newWorker();
  const worker = isPreview ? (previewWorker ??= new pdfjs.PDFWorker({ port: newWorker() })) : new pdfjs.PDFWorker({ port });
  const task = pdfjs.getDocument({
    data: new Uint8Array(await blob.arrayBuffer()),
    worker,
    BinaryDataFactory: EmbeddedData,
    useWorkerFetch: false,
    cMapUrl: "/", standardFontDataUrl: "/", wasmUrl: "/", iccUrl: "/",
  });
  // Without this, a password-protected file would wait forever.
  task.onPassword = () => task.destroy();
  try {
    const pdf = await task.promise;
    ports.set(pdf, port);
    return pdf;
  } catch (error) {
    port?.terminate();
    if (task.destroyed || error?.name === "PasswordException") throw new Error("The PDF is protected by a password.");
    throw new Error("The PDF is damaged or is not a PDF.");
  }
}

export function closePDF(pdf) {
  const stop = () => ports.get(pdf)?.terminate();
  // Firefox can crash when a worker is stopped in the middle of its work, so let it finish; but not forever.
  const limit = setTimeout(stop, 5000);
  pdf.loadingTask.destroy().catch(() => {}).finally(() => { clearTimeout(limit); stop(); });
}

/** Draws a page to fit the given size in screen points; gives the canvas. */
export async function drawPage(pdf, index, { width, height = Infinity }) {
  const page = await pdf.getPage(index + 1);
  const natural = page.getViewport({ scale: 1 });
  const fit = Math.min(width / natural.width, height / natural.height);
  const ratio = Math.min(window.devicePixelRatio || 1, 3);
  // Browsers refuse very large canvases.
  const limit = Math.sqrt(16e6 / (natural.width * natural.height));
  const viewport = page.getViewport({ scale: Math.min(fit * ratio, limit) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  canvas.style.width = `${Math.floor(natural.width * fit)}px`;
  canvas.style.height = `${Math.floor(natural.height * fit)}px`;
  await page.render({ canvas, viewport }).promise;
  return canvas;
}
