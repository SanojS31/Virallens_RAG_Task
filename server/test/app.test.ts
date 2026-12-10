import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";
import { app } from "../src/app.js";
import { retrieve } from "../src/chat.js";
import { db } from "../src/db.js";
import { publish } from "../src/worker.js";

const server = app.listen(0);
const base = `http://localhost:${(server.address() as AddressInfo).port}/api`;
const vector = Array(768).fill(0.1);
const userIds: string[] = [];

after(async () => {
    await db.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [userIds]);
    await db.end();
    server.closeAllConnections();
    server.close();
});

async function newUser() {
    const email = `${randomUUID()}@test.com`;
    const res = await fetch(`${base}/auth/signup`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password: "password123" }),
    });
    assert.equal(res.status, 201);
    const { rows } = await db.query("SELECT id FROM users WHERE email = $1", [email]);
    userIds.push(rows[0].id);
    return { id: rows[0].id as string, cookie: res.headers.getSetCookie()[0].split(";")[0] };
}

async function addDocument(userId: string, status: string, replaces: string | null = null) {
    const { rows } = await db.query(
        "INSERT INTO documents (user_id, name, file, status, replaces_id) VALUES ($1, 'a.pdf', '%PDF-', $2, $3) RETURNING id, user_id",
        [userId, status, replaces],
    );
    return rows[0] as { id: string; user_id: string };
}

async function addCitedAnswer(userId: string, documentId: string) {
    const { rows } = await db.query(
        "INSERT INTO messages (user_id, role, content) VALUES ($1, 'assistant', 'secret') RETURNING id",
        [userId],
    );
    await db.query("INSERT INTO message_sources VALUES ($1, $2)", [rows[0].id, documentId]);
}

const count = async (table: "documents" | "chunks" | "messages", userId: string) =>
    (await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE user_id = $1`, [userId])).rows[0].n;

test("another user cannot see or change my document", async () => {
    const [alice, bob] = [await newUser(), await newUser()];
    const doc = await addDocument(alice.id, "processing");
    await publish(doc, [{ page: 1, content: "alice secret" }], [vector]);
    const asBob = { headers: { cookie: bob.cookie } };

    assert.deepEqual(await (await fetch(`${base}/documents`, asBob)).json(), []);
    assert.equal((await fetch(`${base}/documents/${doc.id}/file`, asBob)).status, 404);
    assert.equal((await fetch(`${base}/documents/${doc.id}`, { ...asBob, method: "DELETE" })).status, 404);

    const body = new FormData();
    body.append("file", new Blob(["%PDF-1.4"]), "b.pdf");
    assert.equal((await fetch(`${base}/documents/${doc.id}/replace`, { ...asBob, method: "POST", body })).status, 409);

    assert.deepEqual(await retrieve(bob.id, vector), []);
    assert.equal((await retrieve(alice.id, vector)).length, 1);
});

test("replace keeps the old version until the new one is ready, then removes it", async () => {
    const user = await newUser();
    const old = await addDocument(user.id, "processing");
    await publish(old, [{ page: 1, content: "30 days" }], [vector]);
    await addCitedAnswer(user.id, old.id);

    const next = await addDocument(user.id, "processing", old.id);
    assert.deepEqual((await retrieve(user.id, vector)).map((r) => r.content), ["30 days"]);

    await publish(next, [{ page: 1, content: "14 days" }], [vector]);
    assert.deepEqual((await retrieve(user.id, vector)).map((r) => r.content), ["14 days"]);
    assert.equal(await count("documents", user.id), 1);
    assert.equal(await count("messages", user.id), 0);
});

test("delete removes the file, its chunks and answers that cited it", async () => {
    const user = await newUser();
    const doc = await addDocument(user.id, "processing");
    await publish(doc, [{ page: 1, content: "secret" }], [vector]);
    await addCitedAnswer(user.id, doc.id);

    const res = await fetch(`${base}/documents/${doc.id}`, { method: "DELETE", headers: { cookie: user.cookie } });
    assert.equal(res.status, 204);
    for (const table of ["documents", "chunks", "messages"] as const) {
        assert.equal(await count(table, user.id), 0);
    }
});