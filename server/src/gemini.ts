import { GoogleGenAI } from "@google/genai";

export const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
export const CHAT_MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export async function retry<T>(work: () => Promise<T>, delayMs = 15_000): Promise<T> {
    for (let attempt = 1; ; attempt++) {
        try {
            return await work();
        } catch (error) {
            const status = (error as { status?: number }).status;
            if (attempt === 4 || (status !== 429 && status !== 500 && status !== 503)) throw error;
            console.warn(`Gemini returned ${status}, retry ${attempt}`);
            await new Promise((done) => setTimeout(done, attempt * delayMs));
        }
    }
}

export async function embed(texts: string[], taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY") {
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += 50) {
        const batch = texts.slice(i, i + 50);
        const response = await retry(
            () =>
                ai.models.embedContent({
                    model: "gemini-embedding-001",
                    contents: batch,
                    config: { taskType, outputDimensionality: 768 },
                }),
            taskType === "RETRIEVAL_QUERY" ? 2000 : 15_000,
        );
        if (response.embeddings?.length !== batch.length) throw new Error("Embedding count mismatch");
        vectors.push(...response.embeddings.map((e) => e.values!));
    }
    return vectors;
}