import { uploadEbookObject } from "@/lib/storage/ebooks";

const MAX_BYTES = 40 * 1024 * 1024;
const FILE_KEY_PATTERN = /^ebooks\/[a-z0-9][a-z0-9._-]*\.(epub|pdf)$/i;

export function isSafeEbookFileKey(fileKey: string): boolean {
  return FILE_KEY_PATTERN.test(fileKey) && !fileKey.includes("..") && !fileKey.includes("\\");
}

function sniffKind(bytes: Uint8Array): "epub" | "pdf" | null {
  const pdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  if (pdf) {
    return "pdf";
  }

  const zip = bytes[0] === 0x50 && bytes[1] === 0x4b;
  if (zip) {
    return "epub";
  }

  return null;
}

export async function putPrivateEbook(input: {
  fileKey: string;
  file: File;
}): Promise<{ byteSize: number; contentType: string }> {
  if (!isSafeEbookFileKey(input.fileKey)) {
    throw new Error("Invalid ebook storage key.");
  }

  if (input.file.size <= 0 || input.file.size > MAX_BYTES) {
    throw new Error("Ebook file must be between 1 byte and 40MB.");
  }

  const buffer = new Uint8Array(await input.file.arrayBuffer());
  const kind = sniffKind(buffer);
  const extension = input.fileKey.split(".").at(-1)?.toLowerCase();

  if (!kind || kind !== extension) {
    throw new Error("File contents must match a PDF or EPUB ebook.");
  }

  const contentType = kind === "pdf" ? "application/pdf" : "application/epub+zip";

  await uploadEbookObject({
    fileKey: input.fileKey,
    bytes: buffer,
    contentType
  });

  return {
    byteSize: buffer.byteLength,
    contentType
  };
}
