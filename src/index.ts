import { fileURLToPath } from "node:url";
import { loadRepos } from "./config.ts";
import { createRepository } from "./repository.ts";

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

for (const repo of loadRepos(file("../repositories.yaml"), file("../state/repositories.yaml"))) createRepository(repo);
