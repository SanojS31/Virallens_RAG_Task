import cookieParser from "cookie-parser";
import express from "express";
import { auth } from "./auth.js";
import { chat } from "./chat.js";
import { documents } from "./documents.js";

export const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use("/api/auth", auth);
app.use("/api/documents", documents);
app.use("/api/chat", chat);

app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Request failed", error.name, error.status ?? error.code ?? "");
    if (error.code === "LIMIT_FILE_SIZE") return void res.status(413).json({ error: "File must be under 10 MB" });
    if (error.status === 429 || error.status === 503) {
        return void res.status(503).json({ error: "The AI service is busy. Please ask again in a moment." });
    }
    res.status(500).json({ error: "Something went wrong. Please try again." });
});