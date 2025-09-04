import { fetchJson, withRetry } from "./github-api";

export type Repository = {
    id: number;
    name: string;
    full_name: string;
    stargazers_count: number;
    forks_count: number;
    watchers_count: number;
    pushed_at: string;
    updated_at: string;
    language: string | null;
    archived: boolean;
    private: boolean;
    html_url: string;
};

export type DeleteProgress = {
    done: number;
    total: number;
    last?: string;
};

const GITHUB_API_BASE = "https://api.github.com";
const GITHUB_AUTH_URL = "https://github.com/login/oauth/authorize";

export class GitHubService {
    private clientId: string;
    private redirectUri: string;
    private token: string | null = null;

    constructor(clientId: string, redirectUri: string) {
        this.clientId = clientId;
        this.redirectUri = redirectUri;
    }

    setToken(token: string | null) {
        this.token = token;
    }

    getToken(): string | null {
        return this.token;
    }

    isAuthenticated(): boolean {
        return !!this.token;
    }

    async login(generateCodeVerifier: () => string, generateCodeChallenge: (v: string) => Promise<string>) {
        const verifier = generateCodeVerifier();
        const challenge = await generateCodeChallenge(verifier);
        try {
            localStorage.setItem("pkce_verifier", verifier);
        } catch {
        }

        const params = new URLSearchParams({
            client_id: this.clientId,
            redirect_uri: this.redirectUri,
            scope: "repo delete_repo",
            response_type: "code",
            code_challenge: challenge,
            code_challenge_method: "S256",
        });

        window.location.href = `${GITHUB_AUTH_URL}?${params.toString()}`;
    }

    async callback(code: string, code_verifierFromStorage?: string): Promise<string | null> {
        const verifier = code_verifierFromStorage ?? localStorage.getItem("pkce_verifier") ?? null;
        if (!verifier) throw new Error("Missing PKCE verifier");

        const res = await fetchJson<{ access_token?: string; error?: string }>(
            "/api/auth/authorize",
            {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code, code_verifier: verifier }),
            }
        );

        if ((res as any).error) {
            throw new Error(String((res as any).error));
        }

        const token = (res as any).access_token as string | undefined;
        if (token) {
            this.setToken(token);
            try {
                localStorage.setItem("gh_token", token);
            } catch {
            }
            localStorage.removeItem("pkce_verifier");
            return token;
        }
        return null;
    }

    async revoke(): Promise<void> {
        const token = this.token ?? localStorage.getItem("gh_token");
        if (!token) return;

        await fetchJson("/api/auth/revoke", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token }),
        })

        this.setToken(null);
        try {
            localStorage.removeItem("gh_token");
        } catch {
        }
    }

    async listRepositories(): Promise<Repository[]> {
        if (!this.token) throw new Error("No authentication token available");

        const repositories: Repository[] = [];
        let page = 1;

        while (true) {
            const url = `${GITHUB_API_BASE}/user/repos?affiliation=owner&per_page=100&page=${page}`;
            const res = await fetch(url, {
                headers: { Authorization: `token ${this.token}` },
            });

            if (!res.ok) {
                if (res.status === 403) {
                    throw new Error("Rate limit exceeded or insufficient permissions");
                }
                throw new Error(`Failed to fetch repos: ${res.status} ${res.statusText}`);
            }

            const data = (await res.json()) as Repository[];
            repositories.push(...data);

            const linkHeader = res.headers.get("Link");
            if (linkHeader && linkHeader.includes('rel="next"')) {
                page++;
            } else {
                break;
            }

            await new Promise((r) => setTimeout(r, 200));
        }

        return repositories;
    }

    async deleteRepositories(
        fullNames: string[],
        concurrency = 5,
        onProgress?: (p: DeleteProgress) => void
    ): Promise<void> {
        if (!this.token) throw new Error("No authentication token available");

        // TESTING: Simulate deletion without actually deleting repos
        // Remove this block when ready for production
        if (process.env.NODE_ENV === 'development') {
            console.log('🧪 TESTING MODE: Simulating repository deletion...');

            let completed = 0;
            const queue = [...fullNames];

            const worker = async () => {
                while (queue.length) {
                    const repo = queue.shift();
                    if (!repo) break;

                    // Simulate API call delay (0.5 to 2 seconds)
                    const delay = Math.random() * 1500 + 500;
                    await new Promise(resolve => setTimeout(resolve, delay));

                    // Simulate occasional failures (10% chance)
                    if (Math.random() < 0.1) {
                        console.log(`🧪 Simulated failure for ${repo}`);
                        // Simulate retry delay
                        await new Promise(resolve => setTimeout(resolve, 1000));
                        // Retry and succeed
                        await new Promise(resolve => setTimeout(resolve, 500));
                        console.log(`🧪 Simulated retry success for ${repo}`);
                    }

                    completed++;
                    onProgress?.({ done: completed, total: fullNames.length, last: repo });
                }
            };

            // Create workers based on concurrency setting
            const workers = Array.from({ length: concurrency }, () => worker());
            await Promise.all(workers);

            console.log('🧪 TESTING MODE: Simulation complete!');
            return;
        }

        // const queue = [...fullNames];
        // let completed = 0;
        // const total = fullNames.length;

        // const worker = async () => {
        //     while (true) {
        //         const repo = queue.shift();
        //         if (!repo) return;

        //         try {
        //             await withRetry(async () => {
        //                 const res = await fetch(`${GITHUB_API_BASE}/repos/${repo}`, {
        //                     method: "DELETE",
        //                     headers: { Authorization: `token ${this.token}` },
        //                 });

        //                 if (res.ok) return;

        //                 if (res.status === 403 || res.status === 429) {
        //                     const retryAfter = Number(res.headers.get("Retry-After") ?? 5);
        //                     throw new Error(`Rate limited: retry after ${retryAfter}s`);
        //                 }

        //                 throw new Error(`Failed to delete ${repo}: ${res.status}`);
        //             }, 3, 700);
        //         } catch (err) {
        //         } finally {
        //             completed++;
        //             onProgress?.({ done: completed, total, last: repo });
        //         }
        //     }
        // };

        // const workers = Array.from({ length: Math.max(1, concurrency) }, () => worker());
        // await Promise.all(workers);
    }
}
