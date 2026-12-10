import { app } from "./app.js";
import { startWorker } from "./worker.js";

app.listen(4000, () => console.log("API on http://localhost:4000"));
await startWorker();