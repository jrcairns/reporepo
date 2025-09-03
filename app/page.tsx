"use client";

import { useEffect, useState } from "react";
import { generateCodeVerifier, generateCodeChallenge } from "@/lib/pkce";
import { deleteRepos } from "@/lib/delete";

const CLIENT_ID = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID!;
const REDIRECT_URI = "http://localhost:3000/callback";

type Repository = {
  id: number;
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
}

export default function Home() {
  const [token, setToken] = useState<string | null>(null);
  const [repos, setRepos] = useState<Repository[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number; last?: string } | null>(
    null
  );
  const [isLoadingRepos, setIsLoadingRepos] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);

  // load token from localStorage
  useEffect(() => {
    const t = localStorage.getItem("gh_token");
    if (t) setToken(t);
  }, []);

  const login = async () => {
    const verifier = generateCodeVerifier();
    const challenge = await generateCodeChallenge(verifier);
    localStorage.setItem("pkce_verifier", verifier);

    const url =
      `https://github.com/login/oauth/authorize?` +
      `client_id=${CLIENT_ID}&redirect_uri=${encodeURIComponent(
        REDIRECT_URI
      )}&scope=delete_repo%20repo&response_type=code&code_challenge=${challenge}&code_challenge_method=S256`;

    window.location.href = url;
  };

  const fetchRepos = async () => {
    if (!token) return;

    setIsLoadingRepos(true);
    setRepoError(null);

    const allRepos: Repository[] = [];
    let page = 1;
    let hasMorePages = true;

    try {
      while (hasMorePages) {
        const res = await fetch(
          `https://api.github.com/user/repos?affiliation=owner&per_page=100&page=${page}`,
          {
            headers: { Authorization: `token ${token}` },
          }
        );

        if (!res.ok) {
          if (res.status === 403) {
            setRepoError('Rate limit exceeded or insufficient permissions');
            break;
          }
          throw new Error(`HTTP error! status: ${res.status}`);
        }

        const data = await res.json();
        allRepos.push(...data);

        // Check if there are more pages using the Link header
        const linkHeader = res.headers.get('Link');
        if (linkHeader && linkHeader.includes('rel="next"')) {
          page++;
        } else {
          hasMorePages = false;
        }

        // Add a small delay to be respectful to GitHub's API
        if (hasMorePages) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }

      console.log(`Fetched ${allRepos.length} repositories from ${page} pages`);
      setRepos(allRepos);
    } catch (error) {
      console.error('Error fetching repositories:', error);
      setRepoError('Failed to fetch repositories. Please try again.');
    } finally {
      setIsLoadingRepos(false);
    }
  };

  const toggleSelect = (repo: string) => {
    setSelected((prev) =>
      prev.includes(repo) ? prev.filter((r) => r !== repo) : [...prev, repo]
    );
  };

  const bulkDelete = async () => {
    if (!token) return;
    setProgress({ done: 0, total: selected.length });
    await deleteRepos(selected, token, 5, (done, total, repo) =>
      setProgress({ done, total, last: repo })
    );
    setSelected([]);
    fetchRepos();
  };

  if (!token) {
    return (
      <div className="p-6">
        <button onClick={login} className="bg-blue-600 text-white px-4 py-2 rounded">
          Login with GitHub
        </button>
      </div>
    );
  }

  return (
    <div className="p-6">
      <button
        onClick={fetchRepos}
        disabled={isLoadingRepos}
        className="bg-gray-200 px-4 py-2 rounded mb-4 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isLoadingRepos ? 'Loading Repos...' : 'Load Repos'}
      </button>

      {repoError && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {repoError}
        </div>
      )}

      {isLoadingRepos && (
        <div className="text-gray-600 mb-4">
          Loading repositories... This may take a moment for accounts with many repos.
        </div>
      )}

      {repos.length > 0 && (
        <div className="mb-4">
          <div className="text-sm text-gray-600 mb-2">
            Found {repos.length} repositories
          </div>
          <ul className="space-y-1">
            {repos.map((r) => (
              <li key={r.id} className="flex items-center space-x-2 p-2 hover:bg-gray-50 rounded">
                <input
                  type="checkbox"
                  checked={selected.includes(r.full_name)}
                  onChange={() => toggleSelect(r.full_name)}
                  className="rounded"
                />
                <span className="flex-1">{r.full_name}</span>
                <span className="text-xs text-gray-500">
                  {r.private ? 'Private' : 'Public'} • {r.language || 'No language'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {selected.length > 0 && (
        <button onClick={bulkDelete} className="bg-red-600 text-white px-4 py-2 rounded">
          {progress
            ? `Deleting ${progress.done}/${progress.total}...`
            : `Delete ${selected.length} Repos`}
        </button>
      )}

      {progress && progress.last && (
        <p className="text-gray-600 mt-2">Last deleted: {progress.last}</p>
      )}
    </div>
  );
}
