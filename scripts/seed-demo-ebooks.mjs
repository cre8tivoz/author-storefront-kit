import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { put } from "@vercel/blob";
import { loadEnvFiles } from "./load-env.mjs";

loadEnvFiles();

const token = process.env.BLOB_READ_WRITE_TOKEN;
if (!token) {
  console.error("Missing BLOB_READ_WRITE_TOKEN. Run: vercel env pull .env.local --environment production");
  process.exit(1);
}

const books = [
  {
    fileKey: "ebooks/harbour-letters.epub",
    title: "Harbour Letters",
    author: "Maeve Hart",
    pages: [
      {
        title: "Demo sample — page 1",
        body: "This is a five-page kit demo of <em>Harbour Letters</em>. It exists so checkout, download tokens, and the reader library can be tested without a full manuscript."
      },
      {
        title: "The weatherboard house",
        body: "Nora finds salt in the keyhole and a drawer that still smells of linseed oil. Nothing in the house announces itself as important until she opens the second envelope."
      },
      {
        title: "Low tide",
        body: "At low tide the harbour shows its ribs: pylons, rust, a child's sandal lodged between stones. The letters mention each of these things as if they were witnesses."
      },
      {
        title: "Unsent",
        body: "Every letter in the drawer ends mid-sentence. Nora reads them in the order they were written, not the order they were meant to arrive."
      },
      {
        title: "End of demo sample",
        body: "Replace this file from Studio at <code>/admin</code> when the real EPUB is ready. Delivery always stays through hashed download links, never a public Blob URL."
      }
    ]
  },
  {
    fileKey: "ebooks/red-clay-road.epub",
    title: "Red Clay Road",
    author: "Maeve Hart",
    pages: [
      {
        title: "Demo sample — page 1",
        body: "This is a five-page kit demo of <em>Red Clay Road</em>. Use it to verify ebook fulfilment on the author storefront kit."
      },
      {
        title: "Borrowed hall",
        body: "The microphone squeals once, then settles. Twelve folding chairs face a stage made from trestles and a rug that still holds the smell of last week's dance class."
      },
      {
        title: "Red clay",
        body: "After rain the road turns the colour of terracotta. Every car leaves a pale ribbon where the tyres have pressed the water out."
      },
      {
        title: "Routine",
        body: "Creative work survives in the boring hours: the drive back, the email to the venue, the notebook entry written standing up in a service-station carpark."
      },
      {
        title: "End of demo sample",
        body: "Upload the finished EPUB from Studio when you are ready. This placeholder is intentionally short and safe to delete."
      }
    ]
  }
];

function escapeXml(value) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function chapterXhtml(book, page, index) {
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" lang="en-AU">
  <head>
    <title>${escapeXml(page.title)}</title>
    <style>
      body { font-family: Georgia, serif; line-height: 1.6; margin: 2rem; color: #171411; }
      h1 { font-size: 1.4rem; margin-bottom: 1rem; }
      p { margin: 0; }
      .meta { color: #5f564e; font-size: 0.9rem; margin-bottom: 1.5rem; }
      code { font-family: ui-monospace, monospace; font-size: 0.9em; }
    </style>
  </head>
  <body>
    <p class="meta">${escapeXml(book.title)} · demo page ${index + 1} of ${book.pages.length}</p>
    <h1>${escapeXml(page.title)}</h1>
    <p>${page.body}</p>
  </body>
</html>`;
}

function buildEpub(book) {
  const root = mkdtempSync(join(tmpdir(), "demo-epub-"));
  const metaInf = join(root, "META-INF");
  const oebps = join(root, "OEBPS");
  mkdirSync(metaInf, { recursive: true });
  mkdirSync(oebps, { recursive: true });

  writeFileSync(join(root, "mimetype"), "application/epub+zip", "utf8");
  writeFileSync(
    join(metaInf, "container.xml"),
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
    "utf8"
  );

  const chapterFiles = book.pages.map((page, index) => {
    const fileName = `chapter-${String(index + 1).padStart(2, "0")}.xhtml`;
    writeFileSync(join(oebps, fileName), chapterXhtml(book, page, index), "utf8");
    return fileName;
  });

  const manifestItems = chapterFiles
    .map(
      (fileName, index) =>
        `    <item id="chapter-${index + 1}" href="${fileName}" media-type="application/xhtml+xml"/>`
    )
    .join("\n");

  const spineItems = chapterFiles
    .map((_, index) => `    <itemref idref="chapter-${index + 1}"/>`)
    .join("\n");

  writeFileSync(
    join(oebps, "content.opf"),
    `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="book-id">urn:uuid:author-storefront-kit-${book.fileKey.replace(/\W/g, "-")}</dc:identifier>
    <dc:title>${escapeXml(book.title)} (Kit demo sample)</dc:title>
    <dc:creator>${escapeXml(book.author)}</dc:creator>
    <dc:language>en-AU</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta>
  </metadata>
  <manifest>
${manifestItems}
  </manifest>
  <spine>
${spineItems}
  </spine>
</package>`,
    "utf8"
  );

  const output = join(root, `${book.title.replace(/\s+/g, "-").toLowerCase()}.epub`);
  execFileSync("zip", ["-X0", output, "mimetype"], { cwd: root });
  execFileSync("zip", ["-Xr", output, "META-INF", "OEBPS"], { cwd: root });

  const bytes = readFileSync(output);
  rmSync(root, { recursive: true, force: true });
  return bytes;
}

const access = process.env.BLOB_ACCESS === "public" ? "public" : "private";

for (const book of books) {
  const bytes = buildEpub(book);
  await put(book.fileKey, bytes, {
    access,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/epub+zip",
    token
  });
  console.log(`Uploaded ${book.fileKey} (${bytes.byteLength} bytes, ${book.pages.length} pages).`);
}

console.log("Demo ebooks ready in Blob.");
