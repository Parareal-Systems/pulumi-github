import * as github from "@pulumi/github";
import type { ManagedRepo } from "./config.ts";
import { PrivateReporting } from "./reporting.ts";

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
      isTemplate: repo.template,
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
      cname: repo.domain,
      // Left out unless given: until the domain has its certificate GitHub refuses this setting, even as false
      httpsEnforced: repo.forceHttps,
    }, { protect: true });
  }
  // GitHub only has it for public repositories, and an archived one can't be changed
  if (repo.visibility === "public" && !repo.archived) {
    new PrivateReporting(repo.name, { owner: made.fullName.apply((name) => name.split("/")[0]), repository: made.name });
  }
  return made;
}
