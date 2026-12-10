"use client";
import { useState, type FormEvent } from "react";
import { api, json } from "./api";

const field = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20";

export default function AuthScreen({ onSignedIn }: { onSignedIn: (email: string) => void }) {
    const [signup, setSignup] = useState(false);
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [confirm, setConfirm] = useState("");
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    async function submit(e: FormEvent) {
        e.preventDefault();
        if (signup && password !== confirm) return setError("Passwords do not match");
        setBusy(true);
        setError("");
        try {
            const user = await api(`/auth/${signup ? "signup" : "login"}`, json({ email, password }));
            onSignedIn(user.email);
        } catch (err) {
            setError((err as Error).message);
            setBusy(false);
        }
    }

    return (
        <main className="flex min-h-dvh items-center justify-center bg-[#eef3f1] p-4">
            <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white p-8 shadow-xl shadow-teal-950/10">
                <div className="text-center">
                    <h1 className="text-2xl font-semibold">{signup ? "Create your account" : "Welcome back"}</h1>
                    <p className="mt-1 text-sm text-slate-500">Ask your documents. See where every answer came from.</p>
                </div>
                <label className="block text-sm font-medium">
                    Email
                    <input className={field} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </label>
                <label className="block text-sm font-medium">
                    Password
                    <input className={field} type="password" required minLength={8} maxLength={72} autoComplete={signup ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
                </label>
                {signup && (
                    <label className="block text-sm font-medium">
                        Confirm password
                        <input className={field} type="password" required autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
                    </label>
                )}
                {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
                <button disabled={busy} className="w-full cursor-pointer rounded-lg bg-teal-800 py-2.5 font-medium text-white hover:bg-teal-900 disabled:opacity-60">
                    {busy ? "Please wait…" : signup ? "Create account" : "Log in"}
                </button>
                <p className="text-center text-sm text-slate-500">
                    {signup ? "Already have an account?" : "New here?"}{" "}
                    <button type="button" className="cursor-pointer font-medium text-teal-800 underline" onClick={() => { setSignup(!signup); setError(""); setConfirm(""); }}>
                        {signup ? "Log in" : "Create account"}
                    </button>
                </p>
            </form>
        </main>
    );
}