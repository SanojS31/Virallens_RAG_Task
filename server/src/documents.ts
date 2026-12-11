import { Router } from "express";
import multer from "multer";
import type { PoolClient } from "pg";
import { z } from "zod";
import { requireUser } from "./auth.js";
import { db, transaction } from "./db.js";

const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 0 },
    defParamCharset: "utf8",
}).single("file");

const isPdf = (file?: Express.Multer.File) => file?.buffer.subarray(0, 5).toString() === "%PDF-";

export async function removeDocuments(client: PoolClient, userId: string, ids: string[]) {
    await client.query(
        `DELETE FROM messages WHERE user_id = $1 AND id IN
       (SELECT message_id FROM message_sources WHERE document_id = ANY($2::uuid[]))`,
        [userId, ids],
    );
    await client.query("DELETE FROM documents WHERE user_id = $1 AND id = ANY($2::uuid[])", [userId, ids]);
}

export const documents = Router();
documents.use(requireUser);

documents.get("/", async (_req, res) => {
    const { rows } = await db.query(
        `SELECT id, name, status, error, replaces_id, created_at
     FROM documents WHERE user_id = $1 ORDER BY created_at DESC`,
        [res.locals.userId],
    );
    res.json(rows);
});

documents.post("/", upload, async (req, res) => {
    if (!isPdf(req.file)) return void res.status(400).json({ error: "Upload a PDF file" });
    const same = await db.query("SELECT 1 FROM documents WHERE user_id = $1 AND name = $2 LIMIT 1", [
        res.locals.userId,
        req.file!.originalname,
    ]);
    if (same.rowCount) {
        return void res.status(409).json({ error: "You already have a file with this name. Use Replace on it, or rename the new file." });
    }
    const { rows } = await db.query(
        "INSERT INTO documents (user_id, name, file) VALUES ($1, $2, $3) RETURNING id, name, status",
        [res.locals.userId, req.file!.originalname, req.file!.buffer],
    );
    res.status(201).json(rows[0]);
});

documents.post("/:id/replace", upload, async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) return void res.status(404).json({ error: "Not found" });
    if (!isPdf(req.file)) return void res.status(400).json({ error: "Upload a PDF file" });
    const userId = res.locals.userId;

    const created = await transaction(async (client) => {
        const old = await client.query(
            "SELECT 1 FROM documents WHERE id = $1 AND user_id = $2 AND status IN ('ready','failed') FOR UPDATE",
            [id.data, userId],
        );
        if (!old.rowCount) return null;
        await client.query(
            "DELETE FROM documents WHERE replaces_id = $1 AND user_id = $2 AND status = 'failed'",
            [id.data, userId],
        );
        const { rows } = await client.query(
            `INSERT INTO documents (user_id, name, file, replaces_id) VALUES ($1, $2, $3, $4)
       ON CONFLICT (replaces_id) DO NOTHING RETURNING id, name, status`,
            [userId, req.file!.originalname, req.file!.buffer, id.data],
        );
        return rows[0] ?? null;
    });

    if (!created) return void res.status(409).json({ error: "This document cannot be replaced right now" });
    res.status(201).json(created);
});

documents.delete("/:id", async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) return void res.status(404).json({ error: "Not found" });
    const userId = res.locals.userId;

    const found = await transaction(async (client) => {
        const { rows } = await client.query(
            "SELECT id FROM documents WHERE user_id = $2 AND (id = $1 OR replaces_id = $1) FOR UPDATE",
            [id.data, userId],
        );
        if (!rows.some((row) => row.id === id.data)) return false;
        await removeDocuments(client, userId, rows.map((row) => row.id));
        return true;
    });

    if (!found) return void res.status(404).json({ error: "Not found" });
    res.status(204).end();
});

documents.get("/:id/file", async (req, res) => {
    const id = z.uuid().safeParse(req.params.id);
    const { rows } = id.success
        ? await db.query("SELECT file FROM documents WHERE id = $1 AND user_id = $2", [id.data, res.locals.userId])
        : { rows: [] };
    if (!rows[0]) return void res.status(404).json({ error: "Not found" });
    res.set({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline" });
    res.type("application/pdf").send(rows[0].file);
});