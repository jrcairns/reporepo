"use client";
import { useEffect } from "react";

const CLIENT_ID = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID!;
const REDIRECT_URI = "http://localhost:3000/callback";

export default function Callback() {
    useEffect(() => {
        const url = new URL(window.location.href);
        const code = url.searchParams.get("code");
        const verifier = localStorage.getItem("pkce_verifier");

        if (!code || !verifier) return;

        (async () => {
            const res = await fetch("/api/auth/github", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    code,
                    code_verifier: verifier,
                }),
            });

            const data = await res.json();
            if (data.access_token) {
                localStorage.setItem("gh_token", data.access_token);
                window.location.href = "/";
            }
        })();
    }, []);

    return <p className="p-6">Finishing login...</p>;
}
