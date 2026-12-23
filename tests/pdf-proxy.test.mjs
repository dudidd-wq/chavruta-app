import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const swSrc = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");

function loadPdfHelpers(gatewayUrl = "https://chavruta-source-reader.dudidd.chatgpt.site") {
  const startGw = appSrc.indexOf("function sourceGateway()");
  const endGw = appSrc.indexOf("const CITE_LICENSE_CREDIT");
  const startOpts = appSrc.indexOf("const SOURCE_PDF_ASSETS");
  const endOpts = appSrc.indexOf("// PDF.js 6.4.299");
  const startUrl = appSrc.indexOf("function sourceURL(");
  const endUrl = appSrc.indexOf("function sourceTarget(");
  const startProxy = appSrc.indexOf("const SOURCE_PDF_MAX_BYTES");
  const endProxy = appSrc.indexOf("function sourceSection(");
  assert.ok(startGw > 0 && endGw > startGw, "sourceGateway slice found");
  assert.ok(startOpts > 0 && endOpts > startOpts, "sourcePDFOptions slice found");
  assert.ok(startUrl > 0 && endUrl > startUrl, "sourceURL slice found");
  assert.ok(startProxy > 0 && endProxy > startProxy, "pdf proxy slice found");

  const snippet = [
    appSrc.slice(startGw, endGw),
    appSrc.slice(startOpts, endOpts),
    appSrc.slice(startUrl, endUrl),
    appSrc.slice(startProxy, endProxy),
    "globalThis.__exports = { sourceGateway, sourcePDFOptions, sourceURL, SOURCE_PDF_PROXY_HOSTS, SOURCE_PDF_CORS_BLOCKED_HOSTS, sourcePdfCleanUrl, sourcePdfProxyUrl, sourcePdfKnownNoCors, sourcePDFStreamOptions, sourcePdfDriveViewer };"
  ].join("\n");

  const sandbox = {
    URL,
    Set,
    encodeURIComponent,
    decodeURIComponent,
    navigator: { pdfViewerEnabled: false, userAgent: "Android" },
    document: {
      querySelector: sel => sel.includes("chavruta-source-gateway") && gatewayUrl ? { content: gatewayUrl } : null
    }
  };
  vm.runInNewContext(snippet, sandbox);
  return sandbox.__exports;
}

test("sourcePdfProxyUrl builds gateway /v1/pdf URL only for allowlisted https PDFs", () => {
  const h = loadPdfHelpers();
  const col = "https://media.col.org.il/files/uploads/original/2019/03/5c9fbc632833f_1553972323.pdf#page=12";
  assert.equal(
    h.sourcePdfProxyUrl(col),
    "https://chavruta-source-reader.dudidd.chatgpt.site/v1/pdf?url=" +
      encodeURIComponent("https://media.col.org.il/files/uploads/original/2019/03/5c9fbc632833f_1553972323.pdf")
  );
  assert.equal(h.sourcePdfProxyUrl("https://www.kehot.org/Content/kuntreisim/10/28/2025/--.pdf"),
    "https://chavruta-source-reader.dudidd.chatgpt.site/v1/pdf?url=" +
      encodeURIComponent("https://www.kehot.org/Content/kuntreisim/10/28/2025/--.pdf"));
  assert.equal(h.sourcePdfProxyUrl("https://chabadpedia.co.il/images/c/c3/test.PDF"),
    "https://chavruta-source-reader.dudidd.chatgpt.site/v1/pdf?url=" +
      encodeURIComponent("https://chabadpedia.co.il/images/c/c3/test.PDF"));

  // Disallowed / unsafe inputs return empty string
  for (const bad of [
    "https://example.com/file.pdf",
    "http://media.col.org.il/file.pdf",
    "https://user:pass@media.col.org.il/file.pdf",
    "https://media.col.org.il:8443/file.pdf",
    "https://media.col.org.il/page.html",
    "https://media.col.org.il/%2e%2e/secret.pdf",
    "https://www.col.org.il/x/book.pdf"
  ]) {
    assert.equal(h.sourcePdfProxyUrl(bad), "", `expected empty proxy URL for ${bad}`);
  }

  // No gateway configured -> empty string
  const noGw = loadPdfHelpers("");
  assert.equal(noGw.sourcePdfProxyUrl(col), "");
});

test("known CORS-blocked hosts route proactively via proxy while CORS-enabled shop.sie.org stays direct-first", () => {
  const h = loadPdfHelpers();
  assert.equal(h.sourcePdfKnownNoCors("https://media.col.org.il/a.pdf"), true);
  assert.equal(h.sourcePdfKnownNoCors("https://www.kehot.org/a.pdf"), true);
  assert.equal(h.sourcePdfKnownNoCors("https://chabadpedia.co.il/a.pdf"), true);
  assert.equal(h.sourcePdfKnownNoCors("https://shop.sie.org/cdn/a.pdf"), false);
  assert.ok(h.SOURCE_PDF_PROXY_HOSTS.has("shop.sie.org"));
  assert.equal(h.sourcePdfKnownNoCors("https://example.com/a.pdf"), false);
});

test("sourcePDFStreamOptions configures range streaming and inherits cMap/font/wasm options", () => {
  const h = loadPdfHelpers();
  const base = h.sourcePDFOptions(new Uint8Array());
  const stream = h.sourcePDFStreamOptions("https://chavruta-source-reader.dudidd.chatgpt.site/v1/pdf?url=test");
  assert.equal(stream.url, "https://chavruta-source-reader.dudidd.chatgpt.site/v1/pdf?url=test");
  assert.equal("data" in stream, false);
  assert.equal(stream.disableAutoFetch, true);
  assert.equal(stream.disableStream, true);
  assert.equal(stream.withCredentials, false);
  assert.ok(stream.rangeChunkSize >= 65536);
  assert.equal(stream.cMapUrl, base.cMapUrl);
  assert.equal(stream.cMapPacked, base.cMapPacked);
  assert.equal(stream.standardFontDataUrl, base.standardFontDataUrl);
  assert.equal(stream.wasmUrl, base.wasmUrl);
  assert.equal(stream.isEvalSupported, false);
  assert.equal(stream.stopAtErrors, true);
});

test("fallback Drive Viewer URL and cache-busting versions are intact", () => {
  const h = loadPdfHelpers();
  const orig = "https://media.col.org.il/files/book.pdf#page=3";
  assert.equal(
    h.sourcePdfDriveViewer(orig),
    "https://drive.google.com/viewerng/viewer?embedded=true&hl=iw&url=" +
      encodeURIComponent("https://media.col.org.il/files/book.pdf")
  );
  assert.match(indexHtml, /app\.js\?v=pdf-proxy-20261223/);
  assert.match(swSrc, /CACHE_VERSION\s*=\s*"v26-pdf-proxy-20261223"/);
});
