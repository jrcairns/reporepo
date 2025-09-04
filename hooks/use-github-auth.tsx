// hooks/useGitHubAuth.ts
"use client";

import { useCallback, useEffect, useState } from "react";
import { useGitHubContext } from "@/context/github-provider";
import { generateCodeVerifier, generateCodeChallenge } from "@/lib/pkce";
import { toast } from "sonner";

export function useGitHubAuth() {
  const { service, token, setToken } = useGitHubContext();
  const [isProcessingAuth, setIsProcessingAuth] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");

    if (code) {
      (async () => {
        setIsProcessingAuth(true);
        try {
          const newToken = await service.callback(code, undefined);
          if (newToken) setToken(newToken);

          window.history.replaceState({}, document.title, window.location.pathname);
        } catch (err) {
          console.error("GitHub callback failed", err);
          toast?.error?.("Failed to complete authentication");
        } finally {
          setIsProcessingAuth(false);
        }
      })();
    }
  }, [service, setToken]);

  const login = useCallback(async () => {
    await service.login(generateCodeVerifier, generateCodeChallenge);
  }, [service]);

  const logout = useCallback(async () => {
    try {
      await service.revoke();
      setToken(null);
    } catch (err) {
      toast.error(
        <div className="flex flex-col gap-1">
          <span className="leading-none">Failed to revoke grant.</span>
          <a className="leading-none text-[11px] text-muted-foreground" href="https://github.com/settings/applications" target="_blank" rel="noreferrer">
            Click here to revoke manually.
          </a>
        </div>
      );
    }
  }, [service, setToken]);

  return {
    token,
    isAuthenticated: !!token,
    isProcessingAuth,
    login,
    logout,
  };
}
