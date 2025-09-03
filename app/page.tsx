"use client";

import { useEffect, useState, useMemo } from "react";
import { GitHubService, type Repository, type DeleteProgress } from "@/lib/github-service";
import { formatDistance } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

const CLIENT_ID = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID!;
const REDIRECT_URI = "http://localhost:3000/callback";

export default function Home() {
  const [token, setToken] = useState<string | null>(null);
  const [repos, setRepos] = useState<Repository[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [progress, setProgress] = useState<DeleteProgress | null>(null);
  const [isLoadingRepos, setIsLoadingRepos] = useState(false);
  const [repoError, setRepoError] = useState<string | null>(null);

  // Filtering and search state
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "public" | "private">("all");
  const [languageFilter, setLanguageFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"updated" | "name" | "stars" | "forks">("updated");

  // Initialize GitHub service
  const githubService = useMemo(() => new GitHubService(CLIENT_ID, REDIRECT_URI), []);

  // load token from localStorage and set it in the service
  useEffect(() => {
    const t = localStorage.getItem("gh_token");
    if (t) {
      setToken(t);
      githubService.setToken(t);
    }
  }, [githubService]);

  const login = async () => {
    await githubService.login();
  };

  const fetchRepos = async () => {
    if (!token) return;

    setIsLoadingRepos(true);
    setRepoError(null);

    try {
      const allRepos = await githubService.repositories();
      console.log(`Fetched ${allRepos.length} repositories`);
      setRepos(allRepos);
    } catch (error) {
      console.error('Error fetching repositories:', error);
      if (error instanceof Error) {
        setRepoError(error.message);
      } else {
        setRepoError('Failed to fetch repositories. Please try again.');
      }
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

    try {
      await githubService.delete(selected, 5, (progress) =>
        setProgress(progress)
      );
      setSelected([]);
      fetchRepos();
    } catch (error) {
      console.error('Error during bulk delete:', error);
      setRepoError('Failed to delete some repositories. Please try again.');
    }
  };

  // Get unique languages for filter dropdown
  const availableLanguages = useMemo(() => {
    const languages = repos
      .map(repo => repo.language)
      .filter(Boolean)
      .filter((lang, index, arr) => arr.indexOf(lang) === index)
      .sort();

    // Debug: log available languages
    if (languages.length > 0) {
      console.log('Available languages:', languages);
    }

    return languages;
  }, [repos]);

  // Filter and sort repositories
  const filteredAndSortedRepos = useMemo(() => {
    let filtered = repos.filter(repo => {
      // Search filter
      if (searchQuery && !repo.full_name.toLowerCase().includes(searchQuery.toLowerCase())) {
        return false;
      }

      // Type filter
      if (typeFilter === "public" && repo.private) return false;
      if (typeFilter === "private" && !repo.private) return false;

      // Language filter
      if (languageFilter !== "all" && repo.language !== languageFilter) return false;

      return true;
    });

    // Sort repositories
    filtered.sort((a, b) => {
      switch (sortBy) {
        case "name":
          return a.full_name.localeCompare(b.full_name);
        case "stars":
          return b.stargazers_count - a.stargazers_count;
        case "forks":
          return b.forks_count - a.forks_count;
        case "updated":
        default:
          return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
      }
    });

    return filtered;
  }, [repos, searchQuery, typeFilter, languageFilter, sortBy]);



  if (!token) {
    return (
      <div className="p-6">
        <Button onClick={login} size="lg">
          Login with GitHub
        </Button>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">GitHub Repository Manager</h1>
        <Button
          variant="outline"
          onClick={() => {
            githubService.logout();
            setToken(null);
            setRepos([]);
            setSelected([]);
          }}
        >
          Logout
        </Button>
      </div>

      <Button
        onClick={fetchRepos}
        disabled={isLoadingRepos}
        variant="outline"
        className="mb-4"
      >
        {isLoadingRepos ? 'Loading Repos...' : 'Load Repos'}
      </Button>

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
          {/* GitHub-style search and filters */}
          <Card className="mb-4">
            <CardContent className="p-4">
              <div className="flex flex-col sm:flex-row gap-3">
                {/* Search bar */}
                <div className="flex-1">
                  <Input
                    type="text"
                    placeholder="Find a repository..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>

                {/* Type filter */}
                <Select value={typeFilter} onValueChange={(value) => setTypeFilter(value as "all" | "public" | "private")}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue placeholder="Type" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="public">Public</SelectItem>
                    <SelectItem value="private">Private</SelectItem>
                  </SelectContent>
                </Select>

                {/* Language filter */}
                <Select value={languageFilter} onValueChange={setLanguageFilter}>
                  <SelectTrigger className="w-[160px]">
                    <SelectValue placeholder="Language" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All languages</SelectItem>
                    {availableLanguages.map(lang => (
                      <SelectItem key={lang} value={lang}>{lang}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                {/* Sort dropdown */}
                <Select value={sortBy} onValueChange={(value) => setSortBy(value as "updated" | "name" | "stars" | "forks")}>
                  <SelectTrigger className="w-[160px]">
                    <SelectValue placeholder="Sort by" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="updated">Last updated</SelectItem>
                    <SelectItem value="name">Name</SelectItem>
                    <SelectItem value="stars">Most stars</SelectItem>
                    <SelectItem value="forks">Most forks</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          {/* Repository count and select all */}
          <div className="flex justify-between items-center mb-4">
            <div className={cn(
              "text-sm text-gray-600",
              filteredAndSortedRepos.length !== repos.length && "text-blue-600 font-medium"
            )}>
              {filteredAndSortedRepos.length === repos.length
                ? `${repos.length} repositories`
                : `${filteredAndSortedRepos.length} of ${repos.length} repositories`
              }
            </div>

            {filteredAndSortedRepos.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">
                  {selected.filter(repo =>
                    filteredAndSortedRepos.some(f => f.full_name === repo)
                  ).length} of {filteredAndSortedRepos.length} selected
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const filteredRepoNames = filteredAndSortedRepos.map(r => r.full_name);
                    const currentlySelected = selected.filter(repo =>
                      filteredRepoNames.includes(repo)
                    );

                    if (currentlySelected.length === filteredRepoNames.length) {
                      // Deselect all filtered repos
                      setSelected(prev => prev.filter(repo =>
                        !filteredRepoNames.includes(repo)
                      ));
                    } else {
                      // Select all filtered repos
                      const newSelected = [...selected];
                      filteredRepoNames.forEach(repo => {
                        if (!newSelected.includes(repo)) {
                          newSelected.push(repo);
                        }
                      });
                      setSelected(newSelected);
                    }
                  }}
                >
                  {selected.filter(repo =>
                    filteredAndSortedRepos.some(f => f.full_name === repo)
                  ).length === filteredAndSortedRepos.length
                    ? 'Deselect All'
                    : 'Select All'
                  }
                </Button>
              </div>
            )}
          </div>

          {/* Repository list */}
          <div className="space-y-3">
            {filteredAndSortedRepos.map((repo) => (
              <label
                key={repo.id}
                className={cn(
                  "block cursor-pointer transition-all duration-200",
                  "hover:scale-[1.02] active:scale-[0.98]"
                )}
                htmlFor={`repo-${repo.id}`}
              >
                <Card className={cn(
                  "hover:shadow-md transition-all duration-200",
                  selected.includes(repo.full_name) && [
                    "ring-2 ring-blue-500 ring-offset-2",
                    "border-blue-300",
                    "bg-blue-50/50"
                  ]
                )}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-3">
                          <input
                            id={`repo-${repo.id}`}
                            type="checkbox"
                            checked={selected.includes(repo.full_name)}
                            onChange={() => toggleSelect(repo.full_name)}
                            className="sr-only"
                          />
                          <h3 className={cn(
                            "text-blue-600 font-semibold transition-colors",
                            "hover:text-blue-800 hover:underline"
                          )}>
                            <a
                              href={repo.html_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-block"
                            >
                              {repo.full_name}
                            </a>
                          </h3>
                          <Badge variant={repo.private ? "secondary" : "default"}>
                            {repo.private ? 'Private' : 'Public'}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-4 text-sm text-gray-600">
                          {repo.language && (
                            <div className="flex items-center gap-2">
                              <div className={cn(
                                "w-3 h-3 rounded-full bg-gray-500",
                                {
                                  // Web technologies
                                  "bg-blue-500": repo.language === "TypeScript",
                                  "bg-yellow-400": repo.language === "JavaScript",
                                  "bg-pink-500": repo.language === "HTML",
                                  "bg-purple-500": repo.language === "CSS",

                                  // Popular languages
                                  "bg-blue-600": repo.language === "Python",
                                  "bg-red-500": repo.language === "Ruby",
                                  "bg-green-600": repo.language === "Java",
                                  "bg-orange-500": repo.language === "Rust",
                                  "bg-cyan-500": repo.language === "Go",
                                  "bg-indigo-500": repo.language === "PHP",
                                  "bg-emerald-500": repo.language === "C#",
                                  "bg-violet-500": repo.language === "C++",
                                  "bg-sky-500": repo.language === "Swift",
                                  "bg-rose-500": repo.language === "Kotlin",

                                  // Shell/Scripting
                                  "bg-gray-700": repo.language === "Shell",
                                  "bg-gray-600": repo.language === "PowerShell",
                                  "bg-amber-500": repo.language === "Dart",
                                }
                              )}></div>
                              <span>{repo.language}</span>
                            </div>
                          )}
                          <span>Updated {formatDistance(new Date(repo.updated_at), new Date(), { addSuffix: true })}</span>
                          {repo.stargazers_count > 0 && (
                            <span className="flex items-center gap-1">
                              <span>⭐</span>
                              <span>{repo.stargazers_count}</span>
                            </span>
                          )}
                          {repo.forks_count > 0 && (
                            <span className="flex items-center gap-1">
                              <span>🍴</span>
                              <span>{repo.forks_count}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Sticky delete button */}
      {selected.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 shadow-lg z-50">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">
                {selected.length} repository{selected.length !== 1 ? 's' : ''} selected
              </span>
              {progress && (
                <span className="text-sm text-blue-600">
                  {progress.done}/{progress.total} deleted
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <Button
                variant="outline"
                onClick={() => setSelected([])}
                size="sm"
              >
                Clear Selection
              </Button>
              <Button onClick={bulkDelete} variant="destructive" size="lg">
                {progress
                  ? `Deleting ${progress.done}/${progress.total}...`
                  : `Delete ${selected.length} Repos`}
              </Button>
            </div>
          </div>

          {progress && progress.last && (
            <div className="max-w-7xl mx-auto mt-2">
              <p className={cn(
                "text-sm",
                progress.done === progress.total ? "text-green-600 font-medium" : "text-gray-600"
              )}>
                {progress.done === progress.total
                  ? `Successfully deleted ${progress.total} repositories!`
                  : `Last deleted: ${progress.last}`
                }
              </p>
            </div>
          )}
        </div>
      )}

      {/* Add bottom padding when delete button is visible */}
      {selected.length > 0 && <div className="h-24"></div>}
    </div>
  );
}
