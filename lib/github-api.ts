export type Json = Record<string, unknown> | unknown[];

export async function fetchJson<T = any>(input: RequestInfo, init?: RequestInit): Promise<T> {
    const res = await fetch(input, init);

    const contentType = res.headers.get("content-type") ?? "";
    const isJson = contentType.includes("application/json");

    if (!res.ok) {
        let body: string = "";
        try {
            body = isJson ? JSON.stringify(await res.json()) : await res.text();
        } catch {
            body = "<unable to parse body>";
        }
        throw new Error(`HTTP ${res.status} ${res.statusText} — ${body}`);
    }

    if (isJson) {
        return (await res.json()) as T;
    }

    return (await res.text()) as unknown as T;
}

export async function withRetry<T>(
    fn: () => Promise<T>,
    retries = 3,
    baseDelayMs = 500
): Promise<T> {
    let attempt = 0;
    while (true) {
        try {
            return await fn();
        } catch (err) {
            attempt++;
            if (attempt > retries) throw err;
            const delay = baseDelayMs * Math.pow(2, attempt - 1);
            await new Promise((r) => setTimeout(r, delay));
        }
    }
}
