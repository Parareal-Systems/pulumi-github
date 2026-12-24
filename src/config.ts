/** Reads the lists of repositories: public ones from this project, private ones from the private submodule. */
import { readFileSync } from "node:fs";
import { parse } from "yaml";

export interface Repo {
  name: string;
  description?: string;
  homepage?: string;
  topics?: string[];
  issues?: boolean;
  wiki?: boolean;
  projects?: boolean;
  discussions?: boolean;
  deleteBranchOnMerge?: boolean;
  /** Published with GitHub Actions */
  pages?: boolean;
  /** The site's own address, such as parareal.systems. Set its DNS records first */
  domain?: string;
  /** Sends http visitors of `domain` to https. Only works once GitHub has made the certificate */
  forceHttps?: boolean;
  /** Others can start a repository of their own from it: the button "Use this template" */
  template?: boolean;
  archived?: boolean;
}

export type Visibility = "public" | "private";
export type ManagedRepo = Repo & { visibility: Visibility };

const KEYS: Record<keyof Repo, string> = {
  name: "string",
  description: "string",
  homepage: "string",
  topics: "object",
  issues: "boolean",
  wiki: "boolean",
  projects: "boolean",
  discussions: "boolean",
  deleteBranchOnMerge: "boolean",
  pages: "boolean",
  domain: "string",
  forceHttps: "boolean",
  template: "boolean",
  archived: "boolean",
};

export function parseRepos(text: string, visibility: Visibility, source: string): ManagedRepo[] {
  const list = parse(text)?.repositories;
  if (!Array.isArray(list)) throw new Error(`${source}: "repositories" must be a list`);
  return list.map((repo) => {
    const where = `${source}: ${repo?.name ?? "a repository without a name"}`;
    if (typeof repo?.name !== "string" || !/^[\w.-]+$/.test(repo.name)) throw new Error(`${where}: bad name`);
    for (const [key, value] of Object.entries(repo)) {
      if (!(key in KEYS)) throw new Error(`${where}: unknown setting "${key}"`);
      if (typeof value !== KEYS[key as keyof Repo]) throw new Error(`${where}: "${key}" has the wrong type`);
    }
    if (repo.domain !== undefined) {
      if (!/^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(repo.domain)) throw new Error(`${where}: "domain" must be a plain name like parareal.systems, without https://`);
      if (!repo.pages) throw new Error(`${where}: "domain" needs "pages: true"`);
    }
    if (repo.forceHttps && !repo.domain) throw new Error(`${where}: "forceHttps" needs a "domain"`);
    return { ...repo, visibility };
  });
}

/** A missing file is an error, never "no repositories": that would plan to let go of every private one. */
export function loadRepos(publicFile: string, privateFile: string): ManagedRepo[] {
  const repos = [
    ...parseRepos(readFileSync(publicFile, "utf8"), "public", publicFile),
    ...parseRepos(readFileSync(privateFile, "utf8"), "private", privateFile),
  ];
  const names = repos.map((r) => r.name.toLowerCase());
  const twice = names.find((n, i) => names.indexOf(n) !== i);
  if (twice) throw new Error(`${twice} is listed twice`);
  const domains = repos.flatMap((r) => r.domain ?? []);
  const shared = domains.find((d, i) => domains.indexOf(d) !== i);
  if (shared) throw new Error(`${shared} is the domain of two repositories`);
  return repos;
}
