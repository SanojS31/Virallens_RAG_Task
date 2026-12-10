export async function api(path: string, init?: RequestInit) {
    const res = await fetch(`/api${path}`, init);
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (!res.ok) throw new Error(data?.error ?? "Request failed. Please try again.");
    return data;
}

export const json = (body: object): RequestInit => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
});