"use client";

import { RepoManager } from "@/components/repo-manager";

export default function Home() {
  return (
    <div className="min-h-screen bg-muted p-6">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-2xl font-bold mb-6">Repository Manager Demo</h1>
        <p className="text-muted-foreground mb-8">
          This component now handles GitHub OAuth callbacks on the same page without redirecting to a separate route.
          <br />
          <strong>Important:</strong> Update your GitHub OAuth app's callback URL from <code>/callback</code> to <code>/</code> (or wherever you use this component).
        </p>

        <div className="flex justify-center">
          <RepoManager />
        </div>
      </div>
    </div>
  );
}