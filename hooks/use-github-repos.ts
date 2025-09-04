"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useGitHubContext } from "@/context/github-provider";
import { Repository, DeleteProgress } from "@/lib/github-service";

type DeleteInput = {
    repos: string[];
    concurrency?: number;
    onProgress?: (p: DeleteProgress) => void;
};

export function useGitHubRepos() {
    const { service, token } = useGitHubContext();
    const queryClient = useQueryClient();

    const listQuery = useQuery<Repository[], Error>({
        queryKey: ["github", "repos", token],
        queryFn: () => {
            if (!token) return []
            return service.listRepositories();
        },
        enabled: !!token,
        staleTime: 1000 * 60,
        refetchOnWindowFocus: false,
    });

    const deleteMutation = useMutation<void, Error, DeleteInput>({
        mutationFn: async (input) => {
            if (!token) throw new Error("No token");
            await service.deleteRepositories(input.repos, input.concurrency, (p) => {
                input.onProgress?.(p);
                if (p.last) {
                    const current = queryClient.getQueryData<Repository[]>(["github", "repos", token]);
                    if (current) {
                        queryClient.setQueryData(["github", "repos", token], current.filter((r) => r.full_name !== p.last));
                    }
                }
            });
        },
        onMutate: async (input) => {
            return { prev: null };
        },
        onError: (err, variables, context: any) => {
            if (context?.prev) {
                queryClient.setQueryData(["github", "repos", token], context.prev);
            }
        },
        onSettled: () => {
            queryClient.invalidateQueries({ queryKey: ["github", "repos", token] });
        }
    });

    return {
        repos: listQuery.data ?? [],
        isLoading: listQuery.isLoading,
        isFetching: listQuery.isFetching,
        refetch: listQuery.refetch,
        deleteMutation,
    };
}