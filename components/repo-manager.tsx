"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { GitHubService, type DeleteProgress, type Repository } from "@/lib/github-service";
import { cn } from "@/lib/utils";
import { formatDistance } from "date-fns";
import { Check, Loader2, Lock, X } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";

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

    // Search state
    const [searchQuery, setSearchQuery] = useState("");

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
            toast.error('Failed to complete authentication. Please try again.');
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

        try {
            const allRepos = await githubService.repositories();
            setRepos(allRepos);
        } catch (error) {
            if (error instanceof Error) {
                toast.error(error.message);
            } else {
                toast.error('Failed to fetch repositories. Please try again.');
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
            toast.error('Failed to delete some repositories. Please try again.');
        }
    };

    // Filter and sort repositories
    const filteredAndSortedRepos = useMemo(() => {
        let filtered = repos.filter(repo => {
            // Search filter
            if (searchQuery && !repo.full_name.toLowerCase().includes(searchQuery.toLowerCase())) {
                return false;
            }
            return true;
        });

        // Sort by last updated (most recent first)
        filtered.sort((a, b) => {
            return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
        });

        return filtered;
    }, [repos, searchQuery]);

    // Login state
    if (!token) {
        return (
            <Card className={cn("max-w-sm w-full h-[450px] flex items-center shadow-none justify-center py-4", className)}>
                <CardContent className="text-center h-full w-full px-4">
                    <div className="bg-muted rounded-lg border border-dashed h-full w-full flex items-center justify-center">
                        {isProcessingAuth ? (
                            <div className="flex flex-col items-center gap-3">
                                <Loader2 className="animate-spin size-4" />
                                <p className="text-sm text-muted-foreground">Completing authentication...</p>
                            </div>
                        ) : (
                            <Button onClick={login}>
                                Login with GitHub
                            </Button>
                        )}
                    </div>
                </CardContent>
            </Card>
        );
    }

    // fetch repos state
    if (!repos.length) {
        return (
            <Card className={cn("max-w-sm w-full h-[450px] flex items-center justify-center relative py-4", className)}>
                <CardContent className="text-center px-4 h-full w-full">
                    <div className="bg-muted rounded-lg border border-dashed h-full w-full flex items-center justify-center">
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
                    </div>
                </CardContent>
            </Card>
        );
    }

    return (
        <Card className={cn(
            "max-w-sm relative w-full h-[450px] flex flex-col py-4",
            selected.length > 0 && "h-[508px]",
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

                {repos.length > 0 && (
                    <>
                        {/* Search input */}
                        <div className="mb-3">
                            <Input
                                type="text"
                                placeholder="Search repositories..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="h-8 text-xs"
                            />
                        </div>

                        {/* Select all and count */}
                        {filteredAndSortedRepos.length > 0 && (
                            <div className="flex items-center justify-between mb-2">
                                <span className="text-xs text-muted-foreground tabular-nums">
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
                                            "block w-full cursor-pointer relative border-b last:border-b-0",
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
                                            "absolute right-4 top-1/2 -translate-y-1/2 bg-card border rounded-full p-1 opacity-0",
                                            selected.includes(repo.full_name) && "opacity-100"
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
                    <React.Fragment>
                        <div className="h-0" style={{ height: selected.length > 0 ? "58px" : "0px" }}></div>
                        <div className="absolute inset-x-0 bottom-0 rounded-b-xl bg-card border-t px-4 py-3">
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
                        </div>
                    </React.Fragment>
                )}
            </CardContent>
        </Card>
    );
} 