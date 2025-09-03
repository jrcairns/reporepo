import { generateCodeVerifier, generateCodeChallenge } from './pkce';

export type Repository = {
    id: number;
    name: string;
    full_name: string;
    stargazers_count: number;
    forks_count: number;
    watchers_count: number;
    pushed_at: string;
    updated_at: string;
    language: string;
    archived: boolean;
    private: boolean;
    html_url: string;
};

export type DeleteProgress = {
    done: number;
    total: number;
    last?: string;
};

export class GitHubService {
    private clientId: string;
    private redirectUri: string;
    private token: string | null = null;

    constructor(clientId: string, redirectUri: string) {
        this.clientId = clientId;
        this.redirectUri = redirectUri;
    }

    setToken(token: string) {
        this.token = token;
    }

    getToken(): string | null {
        return this.token;
    }

    async login(): Promise<void> {
        const verifier = generateCodeVerifier();
        const challenge = await generateCodeChallenge(verifier);
        localStorage.setItem("pkce_verifier", verifier);

        const url =
            `https://github.com/login/oauth/authorize?` +
            `client_id=${this.clientId}&redirect_uri=${encodeURIComponent(
                this.redirectUri
            )}&scope=delete_repo%20repo&response_type=code&code_challenge=${challenge}&code_challenge_method=S256`;

        window.location.href = url;
    }

    async callback(code: string, state: string): Promise<string | null> {
        const verifier = localStorage.getItem("pkce_verifier");
        if (!verifier) {
            throw new Error("No PKCE verifier found");
        }

        const response = await fetch("/api/auth/authorize", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                code,
                code_verifier: verifier,
            }),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            throw new Error(`Failed to exchange code for token: ${errorData.error || response.status}`);
        }

        const data = await response.json();

        if (data.error) {
            throw new Error(`OAuth error: ${data.error}`);
        }

        const token = data.access_token;
        if (token) {
            localStorage.setItem("gh_token", token);
            localStorage.removeItem("pkce_verifier");
            return token;
        }

        return null;
    }

    async repositories(): Promise<Repository[]> {
        if (!this.token) {
            throw new Error('No authentication token available');
        }

        const repositories: Repository[] = [];

        let page = 1;
        let hasMorePages = true;

        while (hasMorePages) {
            const res = await fetch(
                `https://api.github.com/user/repos?affiliation=owner&per_page=100&page=${page}`,
                {
                    headers: { Authorization: `token ${this.token}` },
                }
            );

            if (!res.ok) {
                if (res.status === 403) {
                    throw new Error('Rate limit exceeded or insufficient permissions');
                }
                throw new Error(`HTTP error! status: ${res.status}`);
            }

            const data = await res.json();
            repositories.push(...data);

            const linkHeader = res.headers.get('Link');
            if (linkHeader && linkHeader.includes('rel="next"')) {
                page++;
            } else {
                hasMorePages = false;
            }

            if (hasMorePages) {
                await new Promise(resolve => setTimeout(resolve, 200));
            }
        }

        return repositories;
    }

    async delete(
        repos: string[],
        concurrency = 5,
        onProgress?: (progress: DeleteProgress) => void
    ): Promise<void> {
        if (!this.token) {
            throw new Error('No authentication token available');
        }

        let completed = 0;
        const queue = [...repos];

        const worker = async () => {
            while (queue.length) {
                const repo = queue.shift();
                if (!repo) break;

                let attempt = 0;
                let success = false;

                while (!success && attempt < 3) {
                    attempt++;
                    try {
                        const res = await fetch(`https://api.github.com/repos/${repo}`, {
                            method: "DELETE",
                            headers: { Authorization: `token ${this.token}` },
                        });

                        if (res.ok) {
                            success = true;
                        } else if (res.status === 403 || res.status === 429) {
                            const retryAfter = Number(res.headers.get("Retry-After") ?? 5);
                            await new Promise((r) => setTimeout(r, retryAfter * 1000));
                        } else {
                            throw new Error(`Failed to delete ${repo}: ${res.status}`);
                        }
                    } catch (err) {
                        console.error(`Error deleting ${repo}, attempt ${attempt}`, err);
                        await new Promise((r) => setTimeout(r, attempt * 1000));
                    }
                }

                completed++;
                onProgress?.({ done: completed, total: repos.length, last: repo });
            }
        };

        const workers = Array.from({ length: concurrency }, () => worker());
        await Promise.all(workers);
    }

    async logout(): Promise<void> {
        const token = this.token;

        try {
            if (token) {
                await fetch("/api/auth/revoke", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ token }),
                });
            }
        } finally {
            this.token = null;
            localStorage.removeItem("gh_token");
        }
    }
} 