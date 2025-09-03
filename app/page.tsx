"use client";

import { RepoManager } from "@/components/repo-manager";

export default function Home() {
  return (
    <div className="min-h-screen bg-muted p-6">
      <RepoManager />
    </div>
  );
}