"use client";

import { useEffect, useState, useMemo } from "react";
import { GitHubService, type Repository, type DeleteProgress } from "@/lib/github-service";
import { formatDistance } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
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
        <Button onClick={login}>
          Login with GitHub
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="border-b bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <h1 className="text-lg font-semibold text-gray-900">Repository Manager</h1>
            <Button
              variant="ghost"
              onClick={() => {
                githubService.logout();
                setToken(null);
                setRepos([]);
                setSelected([]);
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      </div>

      {/* Main content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="flex items-center justify-between mb-6">
          <Button
            onClick={fetchRepos}
            disabled={isLoadingRepos}
            variant="outline"
          >
            {isLoadingRepos ? 'Loading...' : 'Load repositories'}
          </Button>

          {repos.length > 0 && (
            <div className="text-sm text-gray-500">
              {filteredAndSortedRepos.length === repos.length
                ? `${repos.length} repositories`
                : `${filteredAndSortedRepos.length} of ${repos.length} repositories`
              }
            </div>
          )}
        </div>

        {repoError && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md">
            <p className="text-sm text-red-700">{repoError}</p>
          </div>
        )}

        {isLoadingRepos && (
          <div className="mb-4 p-3 bg-blue-50 border border-blue-200 rounded-md">
            <p className="text-sm text-blue-700">Loading repositories...</p>
          </div>
        )}

        {repos.length > 0 && (
          <div className="space-y-4">
            {/* Compact filters */}
            <div className="flex items-center gap-3">
              <div className="flex-1">
                <Input
                  type="text"
                  placeholder="Search repositories..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="focus:ring-0"
                />
              </div>

              <Select value={typeFilter} onValueChange={(value) => setTypeFilter(value as "all" | "public" | "private")}>
                <SelectTrigger className="w-[120px] h-8">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="public">Public</SelectItem>
                  <SelectItem value="private">Private</SelectItem>
                </SelectContent>
              </Select>

              <Select value={languageFilter} onValueChange={setLanguageFilter}>
                <SelectTrigger className="w-[140px] h-8">
                  <SelectValue placeholder="Language" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All languages</SelectItem>
                  {availableLanguages.map(lang => (
                    <SelectItem key={lang} value={lang}>{lang}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={sortBy} onValueChange={(value) => setSortBy(value as "updated" | "name" | "stars" | "forks")}>
                <SelectTrigger className="w-[140px] h-8">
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

            {/* Select all and repository count */}
            <div className="flex items-center justify-between">
              {filteredAndSortedRepos.length > 0 && (
                <div className="flex items-center gap-3">
                  <span className="text-sm text-gray-500">
                    {selected.filter(repo =>
                      filteredAndSortedRepos.some(f => f.full_name === repo)
                    ).length} of {filteredAndSortedRepos.length} selected
                  </span>
                  <Button
                    variant="ghost"
                    onClick={() => {
                      const filteredRepoNames = filteredAndSortedRepos.map(r => r.full_name);
                      const currentlySelected = selected.filter(repo =>
                        filteredRepoNames.includes(repo)
                      );

                      if (currentlySelected.length === filteredRepoNames.length) {
                        setSelected(prev => prev.filter(repo =>
                          !filteredRepoNames.includes(repo)
                        ));
                      } else {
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
                      ? 'Deselect all'
                      : 'Select all'
                    }
                  </Button>
                </div>
              )}
            </div>

            {/* Repository list with ScrollArea */}
            <ScrollArea className="h-[600px] rounded-lg border border-gray-200 bg-white">
              <div className="p-4 space-y-2">
                {filteredAndSortedRepos.map((repo) => (
                  <label
                    key={repo.id}
                    className={cn(
                      "block cursor-pointer transition-all duration-200",
                      "hover:bg-gray-50 rounded-md p-3"
                    )}
                    htmlFor={`repo-${repo.id}`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        id={`repo-${repo.id}`}
                        type="checkbox"
                        checked={selected.includes(repo.full_name)}
                        onChange={() => toggleSelect(repo.full_name)}
                        className="rounded border-gray-300"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <h3 className="text-sm font-medium text-gray-900 truncate">
                            {repo.full_name}
                          </h3>
                          <Badge variant={repo.private ? "secondary" : "default"} className="text-xs">
                            {repo.private ? 'Private' : 'Public'}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-4 text-xs text-gray-500">
                          {repo.language && (
                            <div className="flex items-center gap-1">
                              <div className={cn(
                                "w-2 h-2 rounded-full bg-gray-500",
                                {
                                  "bg-blue-500": repo.language === "TypeScript",
                                  "bg-yellow-400": repo.language === "JavaScript",
                                  "bg-pink-500": repo.language === "HTML",
                                  "bg-purple-500": repo.language === "CSS",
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
                            <span>⭐ {repo.stargazers_count}</span>
                          )}
                          {repo.forks_count > 0 && (
                            <span>🍴 {repo.forks_count}</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </ScrollArea>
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
                >
                  Clear Selection
                </Button>
                <Button onClick={bulkDelete} variant="destructive">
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
    </div>
  );
}