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

app.listen(4000, () => console.log("API on http://localhost:4000"));
await startWorker();