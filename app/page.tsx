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
  const [repos, setRepos] = useState<any[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number; last?: string } | null>(
    null
  );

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
    const res = await fetch("https://api.github.com/user/repos?affiliation=owner&per_page=100", {
      headers: { Authorization: `token ${token}` },
    });
    const data = await res.json();
    console.log(data)
    setRepos(data);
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
      <button onClick={fetchRepos} className="bg-gray-200 px-4 py-2 rounded mb-4">
        Load Repos
      </button>

      {repos.length > 0 && (
        <ul className="mb-4">
          {repos.map((r) => (
            <li key={r.id} className="flex items-center space-x-2">
              <input
                type="checkbox"
                checked={selected.includes(r.full_name)}
                onChange={() => toggleSelect(r.full_name)}
              />
              <span>{r.full_name}</span>
            </li>
          ))}
        </ul>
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
