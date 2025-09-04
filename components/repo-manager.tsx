"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

import { GitHubService, type DeleteProgress, type Repository } from "@/lib/github-service";
import { cn } from "@/lib/utils";
import { formatDistance } from "date-fns";
import { Check, Loader2, Lock, X } from "lucide-react";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Progress } from "./ui/progress";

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

    const [searchQuery, setSearchQuery] = useState("");

    const githubService = useMemo(() => new GitHubService(CLIENT_ID, REDIRECT_URI), []);

    useEffect(() => {
        const urlParams = new URLSearchParams(window.location.search);
        const code = urlParams.get('code');
        const state = urlParams.get('state');

        if (code) {
            handleOAuthCallback(code, state || '');
        } else {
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
            const token = await githubService.callback(code, state);
            if (token) {
                setToken(token);
                githubService.setToken(token);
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

    const logout = async () => {
        try {
            await githubService.logout();
            setToken(null);
            setRepos([]);
            setSelected([]);
        } catch (error) {
            toast.error(<div className="flex flex-col gap-1">
                <span className="leading-none">Failed to revoke grant.</span>
                <a className="leading-none text-[11px] text-muted-foreground" href="https://github.com/settings/applications" target="_blank">Click here to revoke manually.</a>
            </div>
            );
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
            toast.success(`Successfully deleted ${selected.length} repositories.`);
            setSelected([]);
            fetchRepos();
        } catch (error) {
            toast.error('Failed to delete some repositories. Please try again.');
        } finally {
            setProgress(null);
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
            <div className="max-w-sm w-full mx-auto">
                <Card className={cn("w-full h-[460px] flex items-center justify-center py-4", className)}>
                    <CardContent className="text-center h-full w-full px-4">
                        <div className="bg-muted/50 rounded-lg border border-dashed h-full w-full flex items-center justify-center">
                            {isProcessingAuth ? (
                                <Loader2 className="animate-spin size-4" />
                            ) : (
                                <Button className="flex items-center gap-2.5" onClick={login}>
                                    <svg viewBox="0 0 438.549 438.549"><path fill="currentColor" d="M409.132 114.573c-19.608-33.596-46.205-60.194-79.798-79.8-33.598-19.607-70.277-29.408-110.063-29.408-39.781 0-76.472 9.804-110.063 29.408-33.596 19.605-60.192 46.204-79.8 79.8C9.803 148.168 0 184.854 0 224.63c0 47.78 13.94 90.745 41.827 128.906 27.884 38.164 63.906 64.572 108.063 79.227 5.14.954 8.945.283 11.419-1.996 2.475-2.282 3.711-5.14 3.711-8.562 0-.571-.049-5.708-.144-15.417a2549.81 2549.81 0 01-.144-25.406l-6.567 1.136c-4.187.767-9.469 1.092-15.846 1-6.374-.089-12.991-.757-19.842-1.999-6.854-1.231-13.229-4.086-19.13-8.559-5.898-4.473-10.085-10.328-12.56-17.556l-2.855-6.57c-1.903-4.374-4.899-9.233-8.992-14.559-4.093-5.331-8.232-8.945-12.419-10.848l-1.999-1.431c-1.332-.951-2.568-2.098-3.711-3.429-1.142-1.331-1.997-2.663-2.568-3.997-.572-1.335-.098-2.43 1.427-3.289 1.525-.859 4.281-1.276 8.28-1.276l5.708.853c3.807.763 8.516 3.042 14.133 6.851 5.614 3.806 10.229 8.754 13.846 14.842 4.38 7.806 9.657 13.754 15.846 17.847 6.184 4.093 12.419 6.136 18.699 6.136 6.28 0 11.704-.476 16.274-1.423 4.565-.952 8.848-2.383 12.847-4.285 1.713-12.758 6.377-22.559 13.988-29.41-10.848-1.14-20.601-2.857-29.264-5.14-8.658-2.286-17.605-5.996-26.835-11.14-9.235-5.137-16.896-11.516-22.985-19.126-6.09-7.614-11.088-17.61-14.987-29.979-3.901-12.374-5.852-26.648-5.852-42.826 0-23.035 7.52-42.637 22.557-58.817-7.044-17.318-6.379-36.732 1.997-58.24 5.52-1.715 13.706-.428 24.554 3.853 10.85 4.283 18.794 7.952 23.84 10.994 5.046 3.041 9.089 5.618 12.135 7.708 17.705-4.947 35.976-7.421 54.818-7.421s37.117 2.474 54.823 7.421l10.849-6.849c7.419-4.57 16.18-8.758 26.262-12.565 10.088-3.805 17.802-4.853 23.134-3.138 8.562 21.509 9.325 40.922 2.279 58.24 15.036 16.18 22.559 35.787 22.559 58.817 0 16.178-1.958 30.497-5.853 42.966-3.9 12.471-8.941 22.457-15.125 29.979-6.191 7.521-13.901 13.85-23.131 18.986-9.232 5.14-18.182 8.85-26.84 11.136-8.662 2.286-18.415 4.004-29.263 5.146 9.894 8.562 14.842 22.077 14.842 40.539v60.237c0 3.422 1.19 6.279 3.572 8.562 2.379 2.279 6.136 2.95 11.276 1.995 44.163-14.653 80.185-41.062 108.068-79.226 27.88-38.161 41.825-81.126 41.825-128.906-.01-39.771-9.818-76.454-29.414-110.049z"></path></svg>
                                    <span className="leading-none">Login with Github</span>
                                </Button>
                            )}
                        </div>
                    </CardContent>
                </Card>
                <div className="h-8 mt-2"></div>
            </div>
        );
    }

    // fetch repos state
    if (!repos.length) {
        return (
            <div className="max-w-sm w-full mx-auto">
                <Card className={cn("w-full h-[460px] flex items-center justify-center relative py-4", className)}>
                    <CardContent className="text-center px-4 h-full w-full">
                        <div className="bg-muted/50 rounded-lg border border-dashed h-full w-full flex items-center justify-center">
                            <Button
                                onClick={fetchRepos}
                                disabled={isLoadingRepos}
                                size="sm"
                                className="min-w-[140px]"
                            >
                                {isLoadingRepos ? <Loader2 className="animate-spin size-4" /> : 'Load repositories'}
                            </Button>
                        </div>
                    </CardContent>
                </Card>
                <div className="mt-2 flex justify-center">
                    <Button variant="outline" onClick={logout}>Revoke grant</Button>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-sm mx-auto w-full">
            <Card className={cn(
                "relative w-full h-[460px] flex flex-col py-4 gap-3",
                className)}>
                <CardContent className="flex flex-col h-full px-4">

                    {repos.length > 0 && (
                        <>
                            {/* Search input */}
                            <div className="mb-3">
                                <Input
                                    disabled={!!progress}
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
                                        disabled={!!progress}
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
                                                selected.includes(repo.full_name) && "!bg-muted/50 dark:!bg-background/50",
                                                !!progress && "opacity-50 cursor-not-allowed pointer-events-none"
                                            )}
                                            htmlFor={`repo-${repo.id}`}
                                        >
                                            <div className="flex items-center gap-2">
                                                <input
                                                    disabled={!!progress}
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
                </CardContent>
                {selected.length > 0 && (
                    <CardFooter className="px-4 pt-0">
                        {progress ? (
                            <div className="flex flex-col h-8 justify-between w-full">
                                <Progress value={(progress.done / progress.total) * 100} />
                                <span className="text-xs text-muted-foreground">
                                    {progress?.last}
                                </span>
                            </div>
                        ) : (
                            <div className="flex gap-2 justify-end w-full">
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => setSelected([])}
                                    className=""
                                >
                                    Clear
                                </Button>
                                <Button
                                    onClick={bulkDelete}
                                    variant="destructive"
                                    size="sm"
                                    className="min-w-[80px] tabular-nums"
                                >
                                    Delete {selected.length}
                                </Button>
                            </div>
                        )}
                    </CardFooter>
                )}
            </Card>
            <div className="justify-center mt-2 flex ">
                <Button disabled={!!progress} variant="outline" onClick={logout}>Revoke grant</Button>
            </div>
        </div>
    );
} 