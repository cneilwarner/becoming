// Reading PDFs live in a private Vercel Blob store. A PDF bigger than one request allows
// (Vercel caps request bodies at ~4.5 MB) arrives in numbered parts, stored as separate
// blobs and streamed back to back when the PDF is opened.

import "server-only";
import { del, get, put } from "@vercel/blob";

export const PART_LIMIT = 4 * 1024 * 1024;

/** The Blob store's token. Vercel names it BLOB_READ_WRITE_TOKEN, or <PREFIX>_READ_WRITE_TOKEN when a prefix was chosen. */
function blobToken(): string | undefined {
  if (process.env.BLOB_READ_WRITE_TOKEN) return process.env.BLOB_READ_WRITE_TOKEN;
  const k = Object.keys(process.env).find((n) => n.endsWith("_READ_WRITE_TOKEN") && process.env[n]?.startsWith("vercel_blob_"));
  return k ? process.env[k] : undefined;
}

/** Newer (private) stores authenticate with Vercel OIDC plus the store's id instead of a token. */
function blobStoreId(): string | undefined {
  if (process.env.BLOB_STORE_ID) return process.env.BLOB_STORE_ID;
  const k = Object.keys(process.env).find((n) => n.endsWith("_STORE_ID") && (n.includes("BLOB") || /^store_/i.test(process.env[n] ?? "")));
  return k ? process.env[k] : undefined;
}

/** Credentials for every Blob call: a read-write token if there is one, otherwise OIDC with the store id. */
function auth(): { token?: string; storeId?: string } {
  const token = blobToken();
  if (token) return { token };
  const storeId = blobStoreId();
  return storeId ? { storeId } : {};
}

/** Names (never values) of Blob-related env vars, to diagnose a store that isn't picked up. */
export function blobEnvNames(): string[] {
  return Object.keys(process.env).filter((n) => /BLOB|STORE_ID|READ_WRITE_TOKEN|OIDC/.test(n)).sort();
}

export function blobConfigured(): boolean {
  return !!blobToken() || !!blobStoreId();
}

export function partPath(key: string, part: number): string {
  return `readings/${key}/part-${String(part).padStart(2, "0")}.pdf`;
}

export async function savePart(key: string, part: number, bytes: ArrayBuffer): Promise<string> {
  const r = await put(partPath(key, part), Buffer.from(bytes), {
    access: "private",
    ...auth(),
    contentType: "application/pdf",
    addRandomSuffix: true,
  });
  return r.pathname;
}

export async function deleteParts(pathnames: string[]): Promise<void> {
  if (pathnames.length) await del(pathnames, auth()).catch(() => {});
}

/** The PDF as one stream, part after part. Null if any part is missing. */
export async function openPdf(pathnames: string[]): Promise<ReadableStream<Uint8Array> | null> {
  if (!pathnames.length) return null;
  const first = await get(pathnames[0], { access: "private", ...auth() });
  if (!first || first.statusCode !== 200) return null;
  if (pathnames.length === 1) return first.stream;
  const rest = pathnames.slice(1);
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        await pipe(first.stream, controller);
        for (const p of rest) {
          const r = await get(p, { access: "private", ...auth() });
          if (!r || r.statusCode !== 200) throw new Error(`missing part ${p}`);
          await pipe(r.stream, controller);
        }
        controller.close();
      } catch (e) {
        controller.error(e);
      }
    },
  });
}

async function pipe(s: ReadableStream<Uint8Array>, c: ReadableStreamDefaultController<Uint8Array>) {
  const reader = s.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    c.enqueue(value);
  }
}
