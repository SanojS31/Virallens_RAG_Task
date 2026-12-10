const MAX = 1800;

export function chunkPage(markdown: string): string[] {
    const pieces = markdown.split(/\n\s*\n/).flatMap(splitBlock);
    const chunks: string[] = [];
    let current = "";
    for (const piece of pieces) {
        if (current && current.length + piece.length > MAX) {
            chunks.push(current);
            current = "";
        }
        current += (current ? "\n\n" : "") + piece;
    }
    if (current.trim()) chunks.push(current);
    return chunks;
}

// Split oversized blocks by line, repeating the header row of tables.
function splitBlock(block: string): string[] {
    if (block.length <= MAX) return [block];
    const lines = block.split("\n").flatMap((line) => line.match(/.{1,1800}/g) ?? []);
    const start = lines.findIndex((line, i) => line.startsWith("|") && /^\|[\s:|-]+\|$/.test(lines[i + 1] ?? ""));
    const header = start >= 0 ? lines.slice(start, start + 2) : [];
    const parts: string[] = [];
    let current: string[] = [];
    for (const line of lines) {
        if (current.length && current.join("\n").length + line.length > MAX) {
            parts.push(current.join("\n"));
            current = line.startsWith("|") ? [...header] : [];
        }
        current.push(line);
    }
    parts.push(current.join("\n"));
    return parts;
}