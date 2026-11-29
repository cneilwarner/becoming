// Shared-secret check for the /api/ingest routes that Claude calls: Authorization: Bearer <INGEST_TOKEN>.

import { timingSafeEqual } from "node:crypto";

/** "ok", or why the request was refused. Never reveals the token itself. */
export function checkIngestAuth(req: Request): "ok" | "no_header" | "mismatch" {
  const token = (process.env.INGEST_TOKEN ?? "").trim();
  const raw = req.headers.get("authorization");
  if (!raw || !raw.trim()) return "no_header";
  const given = raw.trim().replace(/^(Bearer\s+)+/i, "").trim();
  if (token.length < 24) return "mismatch";
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b) ? "ok" : "mismatch";
}

/** A 401/503 response when the request may not ingest, otherwise null. */
export function ingestDenied(req: Request): Response | null {
  if (!process.env.INGEST_TOKEN) return Response.json({ error: "INGEST_TOKEN is not set" }, { status: 503 });
  const r = checkIngestAuth(req);
  if (r === "ok") return null;
  const hint = r === "no_header" ? "no Authorization header arrived" : "Authorization header does not match INGEST_TOKEN";
  return Response.json({ error: "unauthorized", reason: r, hint }, { status: 401 });
}
