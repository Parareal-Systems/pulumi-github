import * as github from "@pulumi/github";
import type { ManagedRepo } from "./config.ts";

export function createRepository(repo: ManagedRepo): github.Repository {
  const made = new github.Repository(
    repo.name,
    {
      name: repo.name,
      visibility: repo.visibility,
      description: repo.description ?? "",
      homepageUrl: repo.homepage ?? "",
      topics: repo.topics ?? [],
      hasIssues: repo.issues ?? true,
      hasWiki: repo.wiki ?? false,
      hasProjects: repo.projects ?? true,
      hasDiscussions: repo.discussions ?? false,
      deleteBranchOnMerge: repo.deleteBranchOnMerge ?? false,
      archived: repo.archived ?? false,
      // Should a repository ever be let go in spite of `protect`, archive it instead of deleting it
      archiveOnDestroy: true,
    },
    { protect: true },
  );
  if (repo.pages) {
    new github.RepositoryPages(repo.name, {
      repository: made.name,
      buildType: "workflow",
      ...(repo.domain && { cname: repo.domain, httpsEnforced: repo.forceHttps ?? false }),
    }, { protect: true });
  }
  return made;
}
