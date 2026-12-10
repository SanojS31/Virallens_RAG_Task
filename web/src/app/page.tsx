"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, json } from "./api";
import AuthScreen from "./AuthScreen";

type Doc = { id: string; name: string; status: string; error: string | null; replaces_id: string | null };
type Citation = { documentId: string; name: string; page: number; quote: string };
type Message = { id: string; role: string; content: string; citations: Citation[] };

const small = "cursor-pointer rounded-md px-2 py-1 text-xs font-medium hover:bg-slate-100";

export default function Home() {
  const [user, setUser] = useState<string | null>();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const bottom = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    const [d, m] = await Promise.all([api("/documents"), api("/chat")]);
    setDocs(d);
    setMessages(m);
  }, []);

  useEffect(() => {
    api("/auth/me").then((u) => setUser(u.email)).catch(() => setUser(null));
  }, []);

  const pending = docs.some((d) => d.status === "queued" || d.status === "processing");
  useEffect(() => {
    if (!user) return;
    refresh().catch((e) => setError(e.message));
    if (!pending) return;
    const timer = setInterval(() => refresh().catch(() => { }), 3000);
    return () => clearInterval(timer);
  }, [user, pending, refresh]);

  useEffect(() => {
    bottom.current?.scrollIntoView({ block: "end" });
  }, [messages.length, asking]);

  async function change(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function send(input: HTMLInputElement, path: string) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const body = new FormData();
    body.append("file", file);
    change(() => api(path, { method: "POST", body }));
  }

  const ready = docs.some((d) => d.status === "ready");

  async function ask() {
    const text = question.trim();
    if (!text || asking || !ready) return;
    setAsking(text);
    setQuestion("");
    setError("");
    try {
      await api("/chat", json({ question: text }));
      await refresh();
    } catch (e) {
      setError((e as Error).message);
      setQuestion(text);
    } finally {
      setAsking("");
    }
  }

  if (user === undefined) return <p className="flex min-h-dvh items-center justify-center">Loading…</p>;
  if (!user) return <AuthScreen onSignedIn={setUser} />;

  return (
    <main className="flex h-dvh flex-col md:flex-row">
      <aside className="flex max-h-[40dvh] flex-col gap-3 overflow-y-auto border-slate-200 bg-[#eef3f1] p-3 max-md:border-b md:max-h-none md:w-72 md:border-r">
        <h1 className="px-1 pt-1 text-xl font-bold text-teal-900">Chat with your documents</h1>
        <label className="cursor-pointer rounded-lg bg-teal-800 py-2.5 text-center text-sm font-medium text-white hover:bg-teal-900 focus-within:ring-2">
          Upload PDF
          <input type="file" accept="application/pdf" className="sr-only" disabled={busy} onChange={(e) => send(e.target, "/documents")} />
        </label>
        <div className="flex-1 space-y-2">
          {docs.map((d) => (
            <div key={d.id} className="rounded-lg bg-white p-3 text-sm">
              <p className="break-words font-medium">{d.name}</p>
              <p className={d.status === "ready" ? "text-teal-700" : d.status === "failed" ? "text-red-600" : "animate-pulse text-amber-600"}>
                {d.status === "ready" ? "Ready" : d.status === "failed" ? d.error : d.replaces_id ? "Reading new version…" : "Reading…"}
              </p>
              <div className="mt-1 flex gap-1">
                {(d.status === "ready" || d.status === "failed") && (
                  <label className={small}>
                    Replace
                    <input type="file" accept="application/pdf" className="sr-only" disabled={busy} onChange={(e) => send(e.target, `/documents/${d.id}/replace`)} />
                  </label>
                )}
                <button className={`${small} text-red-600`} disabled={busy} onClick={() => confirm(`Delete ${d.name} and all answers that used it?`) && change(() => api(`/documents/${d.id}`, { method: "DELETE" }))}>
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-3 border-t border-slate-300 pt-3">
          <p className="truncate px-1 text-lg font-semibold" title={user}>{user}</p>
          <button
            className="w-full cursor-pointer rounded-full border-2 border-red-600 py-2.5 text-base font-semibold text-red-600 hover:bg-red-600 hover:text-white"
            onClick={async () => { await api("/auth/logout", { method: "POST" }); location.reload(); }}
          >
            Log out
          </button>
        </div>
      </aside>

      <section className="flex min-h-0 flex-1 flex-col">
        <div className="flex-1 overflow-y-auto px-4">
          <div className="mx-auto max-w-3xl space-y-6 py-6">
            {!messages.length && !asking && (
              <div className="pt-[18vh] text-center">
                <h2 className="text-3xl font-semibold">What do you want to know?</h2>
                <p className="mt-2 text-slate-500">{ready ? "Ask a question about your documents." : "Upload a PDF and wait until it shows Ready."}</p>
              </div>
            )}
            {messages.map((m) =>
              m.role === "user" ? (
                <p key={m.id} className="ml-auto w-fit max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-[#eef3f1] px-4 py-2.5">{m.content}</p>
              ) : (
                <div key={m.id} className="space-y-2 leading-7">
                  <p className="whitespace-pre-wrap">{m.content}</p>
                  {m.citations.map((c, i) => (
                    <details key={i} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">
                      <summary className="cursor-pointer font-medium">{c.name}, page {c.page}</summary>
                      <blockquote className="my-2 whitespace-pre-wrap bg-yellow-100 p-2">{c.quote}</blockquote>
                      <a className="text-teal-800 underline" target="_blank" href={`/api/documents/${c.documentId}/file#page=${c.page}`}>Open source page</a>
                    </details>
                  ))}
                </div>
              ),
            )}
            {asking && (
              <>
                <p className="ml-auto w-fit max-w-[80%] whitespace-pre-wrap break-words rounded-2xl bg-[#eef3f1] px-4 py-2.5">{asking}</p>
                <p className="animate-pulse text-slate-500">Searching your documents…</p>
              </>
            )}
            <div ref={bottom} />
          </div>
        </div>

        <div className="mx-auto w-full max-w-3xl px-4 pb-4">
          {error && <p role="alert" className="mb-2 text-sm text-red-600">{error}</p>}
          <div className="flex items-end gap-2 rounded-3xl border border-slate-300 p-2 shadow-sm focus-within:border-teal-700">
            <textarea
              rows={1}
              maxLength={1000}
              aria-label="Your question"
              className="max-h-40 flex-1 resize-none bg-transparent px-3 py-2 outline-none [field-sizing:content]"
              placeholder={ready ? "Ask about your documents" : "Upload a document to start"}
              disabled={!ready}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(); } }}
            />
            <button onClick={ask} disabled={!ready || !!asking || !question.trim()} className="cursor-pointer rounded-full bg-teal-800 px-4 py-2 text-sm font-medium text-white disabled:opacity-40">
              Send
            </button>
          </div>
          <p className="mt-2 text-center text-xs text-slate-400">Check the source page before making decisions.</p>
        </div>
      </section>
    </main>
  );
}