"use client";

import React, { createContext, useContext, useMemo, useState, useEffect } from "react";
import { GitHubService } from "@/lib/github-service";

const CLIENT_ID = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID!;
const REDIRECT_URI = "http://localhost:3000";

type GitHubContextValue = {
    service: GitHubService;
    token: string | null;
    setToken: (t: string | null) => void;
};

const GitHubContext = createContext<GitHubContextValue | undefined>(undefined);

export const GitHubProvider: React.FC<React.PropsWithChildren<{}>> = ({ children }) => {
    const [token, setTokenState] = useState<string | null>(() => {
        try {
            return typeof window !== "undefined" ? localStorage.getItem("gh_token") : null;
        } catch {
            return null;
        }
    });

    const service = useMemo(() => new GitHubService(CLIENT_ID, REDIRECT_URI), []);

    useEffect(() => {
        service.setToken(token);
    }, [service, token]);

    const setToken = (t: string | null) => {
        setTokenState(t);
        try {
            if (t) localStorage.setItem("gh_token", t);
            else localStorage.removeItem("gh_token");
        } catch {
        }
    };

    return (
        <GitHubContext.Provider value={{ service, token, setToken }}>
            {children}
        </GitHubContext.Provider>
    );
};

export function useGitHubContext() {
    const ctx = useContext(GitHubContext);
    if (!ctx) throw new Error("useGitHubContext must be used within GitHubProvider");
    return ctx;
}
