import cookieParser from "cookie-parser";
import express from "express";
import { auth } from "./auth.js";
import { documents } from "./documents.js";
import { startWorker } from "./worker.js";
import { chat } from "./chat.js";

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use("/api/auth", auth);
app.use("/api/documents", documents);
app.use("/api/chat", chat);

app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error("Request failed", error.name, error.status ?? error.code ?? "");
    if (error.code === "LIMIT_FILE_SIZE") return void res.status(413).json({ error: "File must be under 10 MB" });
    res.status(500).json({ error: "Something went wrong. Please try again." });
});

app.listen(4000, () => console.log("API on http://localhost:4000"));
await startWorker();