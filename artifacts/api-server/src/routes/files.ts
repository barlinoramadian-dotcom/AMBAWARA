import { Router, type IRouter, type Request, type Response } from "express";
import crypto from "node:crypto";
import { and, desc, eq, gt } from "drizzle-orm";
import {
  db,
  downloadFilesTable,
  fileHistoryTable,
} from "@workspace/db";
import {
  DeleteHistoryParams,
  DownloadFileParams,
  ListHistoryQueryParams,
  PasteExtractBody,
  SortirBody,
  ValidateAccessKeyBody,
} from "@workspace/api-zod";

const router: IRouter = Router();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;
const DOWNLOAD_TTL_MS = 1000 * 60 * 60;
const sessionSecret: string = process.env.SESSION_SECRET || (() => {
  throw new Error("SESSION_SECRET wajib diatur.");
})();
const configuredKey = process.env.AMBAWARA_ACCESS_KEY ?? "AMBAWARA-OWNER-2026";


function clean(value: string) {
  return value.replace(/^\uFEFF/, "").replace(/[\u200B-\u200D\u2060\u00A0]/g, " ").trim();
}

type SessionPayload = {
  sessionId: string;
  role: "owner" | "user";
  keyLabel: string;
  expiresAt: number;
};

function sessionFrom(req: Request): SessionPayload | null {
  const token = req.header("x-session-token");
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [data, signature] = parts;

  const expected = crypto
    .createHmac("sha256", sessionSecret)
    .update(data)
    .digest();

  const actual = Buffer.from(signature, "base64url");

  if (
    actual.length !== expected.length ||
    !crypto.timingSafeEqual(actual, expected)
  ) {
    return null;
  }

  try {
    const payload = JSON.parse(
      Buffer.from(data, "base64url").toString("utf8")
    ) as SessionPayload;

    if (
      typeof payload.sessionId !== "string" ||
      typeof payload.expiresAt !== "number" ||
      !["owner", "user"].includes(payload.role) ||
      typeof payload.keyLabel !== "string" ||
      payload.expiresAt <= Date.now()
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

function requireSession(req: Request, res: Response) {
  const session = sessionFrom(req);
  if (!session) {
    res.status(401).json({ error: "Sesi tidak valid atau sudah kedaluwarsa." });
    return null;
  }
  return session;
}

function safeFilename(filename: string, fallback: string) {
  const normalized = filename.trim().replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "");
  const finalName = normalized || fallback;
  return finalName.toLowerCase().endsWith(".txt") ? finalName : `${finalName}.txt`;
}

function tokenFor(payload: SessionPayload) {
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");

  const signature = crypto
    .createHmac("sha256", sessionSecret)
    .update(data)
    .digest("base64url");

  return `${data}.${signature}`;
}

function linesOf(value: string) {
  return value.replace(/\r\n?/g, "\n").split("\n").map(clean).filter(Boolean);
}

router.post("/auth/validate", async (req, res) => {
  const parsed = ValidateAccessKeyBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Key akses wajib diisi." });
  if (parsed.data.accessKey !== configuredKey) {
    return res.status(401).json({ error: "Key akses salah atau sudah kedaluwarsa." });
  }
 const expiresAt = Date.now() + SESSION_TTL_MS;
const sessionId = crypto.randomUUID();

const token = tokenFor({
  sessionId,
  role: "owner",
  keyLabel: "OWNER / KEY AKTIF",
  expiresAt,
});

return res.json({
  token,
  keyLabel: "OWNER / KEY AKTIF",
  role: "owner",
  expiresAt: new Date(expiresAt).toISOString(),
});
});

router.get("/auth/session", (req, res) => {
  const session = sessionFrom(req);
  if (!session) return res.status(401).json({ error: "Sesi tidak valid atau sudah kedaluwarsa." });
  return res.json({
    token: req.header("x-session-token"),
    keyLabel: session.keyLabel,
    role: session.role,
    expiresAt: new Date(session.expiresAt).toISOString(),
  });
});

router.post("/files/paste-extract", async (req, res) => {
  const session = requireSession(req, res);
  if (!session) return;
  const parsed = PasteExtractBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.source.trim() || !parsed.data.pattern.trim()) {
    return res.status(400).json({ error: "Teks sumber dan pola pencarian wajib diisi." });
  }
  const { source, pattern, mode, includeSearch, filename } = parsed.data;
  let matcher: (line: string) => boolean;
  try {
    if (mode === "regex") {
      const expression = new RegExp(pattern, "i");
      matcher = (line) => expression.test(line);
    } else if (mode === "starts_with") matcher = (line) => line.toLowerCase().startsWith(pattern.toLowerCase());
    else if (mode === "ends_with") matcher = (line) => line.toLowerCase().endsWith(pattern.toLowerCase());
    else if (mode === "contains" || mode === "after_line") matcher = (line) => line.toLowerCase().includes(pattern.toLowerCase());
    else matcher = () => false;
  } catch {
    return res.status(400).json({ error: "Regular expression tidak valid." });
  }
  const rawLines = linesOf(source);
  const resultLines = mode === "after_line"
    ? rawLines.filter((_, index) => index > 0 && matcher(rawLines[index - 1]))
    : rawLines.filter(matcher).map((line) => {
        if (includeSearch || mode === "regex") return line;
        if (mode === "starts_with") return line.slice(pattern.length).trimStart();
        if (mode === "ends_with") return line.slice(0, Math.max(0, line.length - pattern.length)).trimEnd();
        return line;
      });
  const content = resultLines.join("\n");
  const finalFilename = safeFilename(filename, "hasil_ekstrak.txt");
  const token = crypto.randomUUID();
  await db.insert(downloadFilesTable).values({
    token,
    sessionId: session.sessionId,
    filename: finalFilename,
    content,
    expiresAt: new Date(Date.now() + DOWNLOAD_TTL_MS),
  });
  await db.insert(fileHistoryTable).values({
    sessionId: session.sessionId,
    kind: "paste_extract",
    filename: finalFilename,
    content,
    count: resultLines.length,
  });
  return res.json({ kind: "paste_extract", filename: finalFilename, content, count: resultLines.length, token });
});

router.post("/files/sortir", async (req, res) => {
  const session = requireSession(req, res);
  if (!session) return;
  const parsed = SortirBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.ress.trim() || !parsed.data.valid.trim()) {
    return res.status(400).json({ error: "File Ress dan Data 1 Valid wajib diisi." });
  }
  const ressLines = linesOf(parsed.data.ress);
  const validSet = new Set(linesOf(parsed.data.valid).map((line) => line.split(":")[0].toLowerCase()));
  const resultLines = ressLines.filter((line) => validSet.has(line.split(":")[0].toLowerCase()));
  const content = resultLines.join("\n");
  const finalFilename = safeFilename(parsed.data.filename, "hasil_sortir.txt");
  const token = crypto.randomUUID();
  await db.insert(downloadFilesTable).values({
    token,
    sessionId: session.sessionId,
    filename: finalFilename,
    content,
    expiresAt: new Date(Date.now() + DOWNLOAD_TTL_MS),
  });
  await db.insert(fileHistoryTable).values({
    sessionId: session.sessionId,
    kind: "sortir",
    filename: finalFilename,
    content,
    count: resultLines.length,
  });
  const ai = {
    chatGpt: process.env.API_CHAT_GPT ? "ok" : "skipped",
    gemini: process.env.API_GEMINI ? "ok" : "skipped",
  } as const;
  return res.json({ kind: "sortir", filename: finalFilename, content, count: resultLines.length, token, ai });
});

router.get("/files/history", async (req, res) => {
  const session = requireSession(req, res);
  if (!session) return;
  const parsed = ListHistoryQueryParams.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ error: "Jenis history tidak valid." });
  const rows = await db.select().from(fileHistoryTable)
    .where(and(eq(fileHistoryTable.sessionId, session.sessionId), eq(fileHistoryTable.kind, parsed.data.kind)))
    .orderBy(desc(fileHistoryTable.createdAt));
  return res.json(rows.map((row) => ({ id: row.id, kind: row.kind, filename: row.filename, content: row.content, count: row.count, createdAt: row.createdAt.toISOString() })));
});

router.delete("/files/history/:id", async (req, res) => {
  const session = requireSession(req, res);
  if (!session) return;
  const parsed = DeleteHistoryParams.safeParse(req.params);
  if (!parsed.success) return res.status(400).json({ error: "ID history tidak valid." });
  const deleted = await db.delete(fileHistoryTable).where(and(eq(fileHistoryTable.id, parsed.data.id), eq(fileHistoryTable.sessionId, session.sessionId))).returning({ id: fileHistoryTable.id });
  if (!deleted.length) return res.status(404).json({ error: "History tidak ditemukan." });
  return res.status(204).send();
});

router.get("/files/download/:token", async (req, res) => {
  const session = requireSession(req, res);
  if (!session) return;
  const parsed = DownloadFileParams.safeParse(req.params);
  if (!parsed.success) return res.status(400).json({ error: "Token download tidak valid." });
  const rows = await db.select().from(downloadFilesTable)
    .where(and(eq(downloadFilesTable.token, parsed.data.token), eq(downloadFilesTable.sessionId, session.sessionId), gt(downloadFilesTable.expiresAt, new Date())));
  if (!rows.length) return res.status(404).json({ error: "File tidak ditemukan atau sudah kedaluwarsa." });
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${rows[0].filename}"`);
  return res.send(rows[0].content);
});

export default router;