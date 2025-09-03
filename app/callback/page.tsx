"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function Callback() {
    const router = useRouter();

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
                router.push("/");
            }
        })();
    }, [router]);

    return <p className="p-6">Finishing login...</p>;
}
