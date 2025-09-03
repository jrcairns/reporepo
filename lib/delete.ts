// lib/deleteRepos.ts
export async function deleteRepos(
    repos: string[],
    token: string,
    concurrency = 5,
    onProgress?: (completed: number, total: number, repo: string) => void
) {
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
                        headers: { Authorization: `token ${token}` },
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
            onProgress?.(completed, repos.length, repo);
        }
    };

    const workers = Array.from({ length: concurrency }, () => worker());
    await Promise.all(workers);
}
