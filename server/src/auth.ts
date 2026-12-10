import bcrypt from "bcryptjs";
import { Router, type RequestHandler, type Response } from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { db } from "./db.js";
import { randomBytes } from "node:crypto";

const secret = process.env.JWT_SECRET || randomBytes(32).toString("hex");
if (secret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");

const credentials = z.object({
    email: z.string().trim().toLowerCase().pipe(z.email()),
    password: z.string().min(8).max(72),
});
const dummyHash = bcrypt.hashSync("dummy-password", 12);
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30 });

function startSession(res: Response, userId: string) {
    const token = jwt.sign({ sub: userId }, secret, { expiresIn: "1d" });
    res.cookie("session", token, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.COOKIE_SECURE === "true",
        maxAge: 24 * 60 * 60 * 1000,
    });
}

export const requireUser: RequestHandler = (req, res, next) => {
    try {
        const payload = jwt.verify(req.cookies.session, secret) as jwt.JwtPayload;
        res.locals.userId = payload.sub;
        next();
    } catch {
        res.status(401).json({ error: "Please log in" });
    }
};

export const auth = Router();

auth.post("/signup", limiter, async (req, res) => {
    const body = credentials.safeParse(req.body);
    if (!body.success) {
        return void res.status(400).json({ error: "Enter a valid email and a password of 8 to 72 characters" });
    }
    const hash = await bcrypt.hash(body.data.password, 12);
    const { rows } = await db.query(
        "INSERT INTO users (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id",
        [body.data.email, hash],
    );
    if (!rows[0]) return void res.status(409).json({ error: "Email already registered" });
    startSession(res, rows[0].id);
    res.status(201).json({ email: body.data.email });
});

auth.post("/login", limiter, async (req, res) => {
    const body = credentials.safeParse(req.body);
    if (!body.success) return void res.status(401).json({ error: "Wrong email or password" });
    const { rows } = await db.query("SELECT id, password_hash FROM users WHERE email = $1", [body.data.email]);
    const ok = await bcrypt.compare(body.data.password, rows[0]?.password_hash ?? dummyHash);
    if (!rows[0] || !ok) return void res.status(401).json({ error: "Wrong email or password" });
    startSession(res, rows[0].id);
    res.json({ email: body.data.email });
});

auth.post("/logout", (_req, res) => {
    res.clearCookie("session").status(204).end();
});

auth.get("/me", requireUser, async (_req, res) => {
    const { rows } = await db.query("SELECT email FROM users WHERE id = $1", [res.locals.userId]);
    if (!rows[0]) return void res.status(401).json({ error: "Please log in" });
    res.json(rows[0]);
});