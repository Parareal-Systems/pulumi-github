import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import * as pulumi from "@pulumi/pulumi";
import { loadRepos, parseRepos } from "./config.ts";

const list = (...lines: string[]) => `repositories:\n${lines.map((l) => `  - ${l}\n`).join("")}`;
const files = (open: string, closed?: string) => {
  const dir = mkdtempSync(join(tmpdir(), "repos-"));
  writeFileSync(join(dir, "open.yaml"), open);
  if (closed !== undefined) writeFileSync(join(dir, "closed.yaml"), closed);
  return [join(dir, "open.yaml"), join(dir, "closed.yaml")] as const;
};

test("visibility follows the file, not the entry", () => {
  const repos = loadRepos(...files(list("{ name: a }"), list("{ name: b }")));
  assert.deepEqual(repos.map((r) => [r.name, r.visibility]), [["a", "public"], ["b", "private"]]);
  assert.throws(() => parseRepos(list("{ name: a, visibility: private }"), "public", "x"), /unknown setting/);
});

test("a missing private list stops everything", () => {
  assert.throws(() => loadRepos(...files(list("{ name: a }"))), /ENOENT/);
  assert.throws(() => loadRepos(...files(list("{ name: a }"), "")), /must be a list/);
});

test("mistakes in the lists are found", () => {
  assert.throws(() => loadRepos(...files(list("{ name: a }"), list("{ name: A }"))), /listed twice/);
  assert.throws(() => parseRepos(list("{ name: a, wiki: yes please }"), "public", "x"), /wrong type/);
  assert.throws(() => parseRepos(list("{ name: a b }"), "public", "x"), /bad name/);
});

test("a domain needs a site, and belongs to one repository", () => {
  const parse = (entry: string) => parseRepos(list(entry), "public", "x");
  assert.equal(parse("{ name: a, pages: true, domain: docs.example.org, forceHttps: true }")[0].domain, "docs.example.org");
  assert.throws(() => parse("{ name: a, domain: example.org }"), /needs "pages: true"/);
  assert.throws(() => parse("{ name: a, pages: true, domain: 'https://example.org/' }"), /plain name/);
  assert.throws(() => parse("{ name: a, pages: true, forceHttps: true }"), /needs a "domain"/);
  const entry = (name: string) => list(`{ name: ${name}, pages: true, domain: example.org }`);
  assert.throws(() => loadRepos(...files(entry("a"), entry("b"))), /two repositories/);
});

test("the public list is valid", () => {
  const path = fileURLToPath(new URL("../repositories.yaml", import.meta.url));
  assert.ok(parseRepos(readFileSync(path, "utf8"), "public", path).length > 0);
});

test("repositories are protected, and archived rather than deleted", async () => {
  const made: pulumi.runtime.MockResourceArgs[] = [];
  await pulumi.runtime.setMocks({
    newResource: (args) => {
      made.push(args);
      return { id: args.name, state: { fullName: `org/${args.name}`, ...args.inputs } };
    },
    call: (args) => args.inputs,
  });
  const { createRepository } = await import("./repository.ts");
  createRepository({ name: "a", visibility: "private", pages: true });
  createRepository({ name: "b", visibility: "public", pages: true, domain: "example.org", forceHttps: true });
  createRepository({ name: "c", visibility: "public", pages: true, domain: "new.example.org" });
  createRepository({ name: "d", visibility: "public", archived: true, template: true });
  await pulumi.runtime.disconnect();
  const find = (type: string, name: string) => made.find((m) => m.type.endsWith(type) && m.name === name)!;
  const repo = find(":Repository", "a"), pages = find(":RepositoryPages", "a"), own = find(":RepositoryPages", "b");
  assert.equal(repo.inputs.visibility, "private");
  assert.equal(repo.inputs.archiveOnDestroy, true);
  assert.equal(repo.inputs.isTemplate, undefined);
  assert.equal(find(":Repository", "d").inputs.isTemplate, true);
  assert.equal(pages.inputs.repository, "a");
  assert.equal(pages.inputs.buildType, "workflow");
  assert.equal(pages.inputs.cname, undefined);
  assert.equal(own.inputs.cname, "example.org");
  assert.equal(own.inputs.httpsEnforced, true);
  assert.equal(find(":RepositoryPages", "c").inputs.httpsEnforced, undefined);
  const reporting = made.filter((m) => m.type.endsWith(":dynamic:Resource"));
  assert.deepEqual(reporting.map((m) => [m.inputs.owner, m.inputs.repository]), [["org", "b"], ["org", "c"]]);
});
