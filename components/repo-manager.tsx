"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GitHubService, type DeleteProgress, type Repository } from "@/lib/github-service";
import { cn } from "@/lib/utils";
import { formatDistance } from "date-fns";
import { Check, Loader2, Lock, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

const CLIENT_ID = process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID!;
const REDIRECT_URI = typeof window !== 'undefined' ? window.location.origin + window.location.pathname : "http://localhost:3000";

interface RepoManagerProps {
    className?: string;
}

export function RepoManager({ className }: RepoManagerProps) {
    const [token, setToken] = useState<string | null>(null);
    const [repos, setRepos] = useState<Repository[]>([]);
    const [selected, setSelected] = useState<string[]>([]);
    const [progress, setProgress] = useState<DeleteProgress | null>(null);
    const [isLoadingRepos, setIsLoadingRepos] = useState(false);
    const [isProcessingAuth, setIsProcessingAuth] = useState(false);
    const [repoError, setRepoError] = useState<string | null>(null);

    // Filtering and search state
    const [searchQuery, setSearchQuery] = useState("");
    const [typeFilter, setTypeFilter] = useState<"all" | "public" | "private">("all");
    const [languageFilter, setLanguageFilter] = useState<string>("all");
    const [sortBy, setSortBy] = useState<"updated" | "name" | "stars" | "forks">("updated");

    // Initialize GitHub service
    const githubService = useMemo(() => new GitHubService(CLIENT_ID, REDIRECT_URI), []);

    // Handle OAuth callback and load token from localStorage
    useEffect(() => {
        // Check if we're returning from GitHub OAuth
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const state = urlParams.get('state');

        if (code) {
            // We're in the OAuth callback flow (state is optional in some OAuth flows)
            handleOAuthCallback(code, state || '');
        } else {
            // Check for existing token
            const t = localStorage.getItem("gh_token");
            if (t) {
                setToken(t);
                githubService.setToken(t);
            }
        }
    }, [githubService]);

    const handleOAuthCallback = async (code: string, state: string) => {
        setIsProcessingAuth(true);
        try {
            // Exchange code for token
            const token = await githubService.handleCallback(code, state);
            if (token) {
                setToken(token);
                githubService.setToken(token);
                // Clear the URL parameters
                window.history.replaceState({}, document.title, window.location.pathname);
            }
        } catch (error) {
            console.error('OAuth callback error:', error);
            setRepoError('Failed to complete authentication. Please try again.');
        } finally {
            setIsProcessingAuth(false);
        }
    };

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

    // Login state
    if (!token) {
        return (
            <Card className={cn("max-w-sm w-full h-[450px] flex items-center justify-center", className)}>
                <CardContent className="text-center">
                    {isProcessingAuth ? (
                        <div className="flex flex-col items-center gap-3">
                            <Loader2 className="animate-spin size-6" />
                            <p className="text-sm text-muted-foreground">Completing authentication...</p>
                        </div>
                    ) : (
                        <Button onClick={login}>
                            Login with GitHub
                        </Button>
                    )}
                </CardContent>
            </Card>
        );
    }

    // fetch repos state
    if (!repos.length) {
        return (
            <Card className={cn("max-w-sm w-full h-[450px] flex items-center justify-center relative", className)}>
                <CardContent className="text-center">
                    <div className="absolute right-0 top-0 -translate-y-1/3 translate-x-1/3">
                        <Button
                            variant="secondary"
                            className="border p-1.5 h-auto w-auto bg-card rounded-full text-muted-foreground hover:text-foreground"
                            size="icon"
                            onClick={() => {
                                githubService.logout();
                                setToken(null);
                                setRepos([]);
                                setSelected([]);
                            }}
                        >
                            <X className="size-3" />
                        </Button>
                    </div>
                    <Button
                        onClick={fetchRepos}
                        disabled={isLoadingRepos}
                        variant="outline"
                        size="sm"
                        className="min-w-[140px]"
                    >
                        {isLoadingRepos ? <Loader2 className="animate-spin size-4" /> : 'Load repositories'}
                    </Button>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className={cn(
            "max-w-sm relative w-full h-[450px] flex flex-col shadow-none py-4",
            selected.length > 0 && "rounded-b-none border-b-0",
            className)}>
            <CardContent className="flex flex-col h-full px-4">
                <div className="absolute right-0 top-0 -translate-y-1/3 translate-x-1/3">
                    <Button
                        variant="secondary"
                        className="border p-1.5 h-auto w-auto bg-card rounded-full text-muted-foreground hover:text-foreground"
                        size="icon"
                        onClick={() => {
                            githubService.logout();
                            setToken(null);
                            setRepos([]);
                            setSelected([]);
                        }}
                    >
                        <X className="size-3" />
                    </Button>
                </div>

                {/* Error and loading states */}
                {repoError && (
                    <div className="mb-3 p-2 bg-destructive/10 border border-destructive/20 rounded text-xs text-destructive-foreground">
                        {repoError}
                    </div>
                )}

                {repos.length > 0 && (
                    <>
                        {/* Compact filters */}
                        <div className="mb-2 space-y-2">
                            <Input
                                type="text"
                                placeholder="Search repos..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-8 text-xs"
                            />

                            <div className="flex gap-1">
                                <Select value={typeFilter} onValueChange={(value) => setTypeFilter(value as "all" | "public" | "private")}>
                                    <SelectTrigger className="flex-1">
                                        <SelectValue placeholder="Type" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="all">All</SelectItem>
                                        <SelectItem value="public">Public</SelectItem>
                                        <SelectItem value="private">Private</SelectItem>
                                    </SelectContent>
                                </Select>

                                <Select value={languageFilter} onValueChange={setLanguageFilter}>
                                    <SelectTrigger className="flex-1">
                                        <SelectValue placeholder="Lang" />
                                    </SelectTrigger>
                                    <SelectContent align="center">
                                        <SelectItem value="all">All</SelectItem>
                                        {availableLanguages.map(lang => (
                                            <SelectItem key={lang} value={lang}>{lang}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>

                                <Select value={sortBy} onValueChange={(value) => setSortBy(value as "updated" | "name" | "stars" | "forks")}>
                                    <SelectTrigger className="flex-1">
                                        <SelectValue placeholder="Sort" />
                                    </SelectTrigger>
                                    <SelectContent align="end">
                                        <SelectItem value="updated">Updated</SelectItem>
                                        <SelectItem value="name">Name</SelectItem>
                                        <SelectItem value="stars">Stars</SelectItem>
                                        <SelectItem value="forks">Forks</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>

                        {/* Select all and count */}
                        {filteredAndSortedRepos.length > 0 && (
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs text-muted-foreground">
                                    {selected.filter(repo =>
                                        filteredAndSortedRepos.some(f => f.full_name === repo)
                                    ).length} of {filteredAndSortedRepos.length} selected
                                </span>
                                <Button
                                    className="p-0 h-auto"
                                    variant="link"
                                    size="sm"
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

                        {/* Scrollable repos list */}
                        <div className="flex-1 overflow-hidden relative">
                            <div className="absolute inset-0 overflow-y-auto rounded-md border flex flex-col items-center">
                                {filteredAndSortedRepos.map((repo) => (
                                    <label
                                        key={repo.id}
                                        className={cn(
                                            "block w-full cursor-pointer transition-all duration-200 relative border-b last:border-b-0",
                                            "hover:bg-background/50 py-2 px-4",
                                            selected.includes(repo.full_name) && "!bg-muted/50 dark:!bg-background/50"
                                        )}
                                        htmlFor={`repo-${repo.id}`}
                                    >
                                        <div className="flex items-center gap-2">
                                            <input
                                                id={`repo-${repo.id}`}
                                                type="checkbox"
                                                checked={selected.includes(repo.full_name)}
                                                onChange={() => toggleSelect(repo.full_name)}
                                                className="sr-only"
                                            />
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <h4 className="text-xs font-medium text-foreground truncate">
                                                        {repo.name}
                                                    </h4>
                                                    {!!repo.private && (
                                                        <Lock className="size-3" />
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                                                    <span className="truncate">
                                                        {formatDistance(new Date(repo.updated_at), new Date(), { addSuffix: true })}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                        <div className={cn(
                                            "absolute right-4 top-1/2 -translate-y-1/2 bg-background border rounded-full p-1 opacity-0 transition-all duration-200 scale-95",
                                            selected.includes(repo.full_name) && "opacity-100 scale-100"
                                        )}>
                                            <Check className="size-3 text-muted-foreground" />
                                        </div>
                                    </label>
                                ))}
                            </div>
                        </div>
                    </>
                )}

                {/* Sticky bottom bar for delete actions */}
                {selected.length > 0 && (
                    <div className="absolute -inset-x-px top-full bg-card rounded-b-xl border px-4 py-3">
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setSelected([])}
                                className="flex-1"
                            >
                                Clear
                            </Button>
                            <Button
                                onClick={bulkDelete}
                                variant="destructive"
                                size="sm"
                                className="flex-1"
                            >
                                {progress
                                    ? `Deleting ${progress.done}/${progress.total}...`
                                    : `Delete ${selected.length}`}
                            </Button>
                        </div>

                        {progress && progress.last && (
                            <p className={cn(
                                "text-xs mt-2",
                                progress.done === progress.total ? "text-green-600 font-medium" : "text-muted-foreground"
                            )}>
                                {progress.done === progress.total
                                    ? `Successfully deleted ${progress.total} repositories!`
                                    : `Last deleted: ${progress.last}`
                                }
                            </p>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
} 