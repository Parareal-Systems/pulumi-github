import * as pulumi from "@pulumi/pulumi";

interface Inputs {
  owner: string;
  repository: string;
}

// Pulumi keeps the code of this provider in the state, so it only uses what Node has built in, and the token is read
// when it runs: it must not get into the state.
async function enable({ owner, repository }: Inputs): Promise<void> {
  const api = process.env.GITHUB_API_URL ?? "https://api.github.com";
  const response = await fetch(`${api}/repos/${owner}/${repository}/private-vulnerability-reporting`, {
    method: "PUT",
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, accept: "application/vnd.github+json" },
  });
  if (!response.ok) throw new Error(`${repository}: private vulnerability reporting: ${response.status} ${await response.text()}`);
}

const provider: pulumi.dynamic.ResourceProvider<Inputs, Inputs> = {
  async create(inputs) {
    await enable(inputs);
    return { id: inputs.repository, outs: inputs };
  },
  async update(_id, _olds, news) {
    await enable(news);
    return { outs: news };
  },
  // No delete: GitHub only has the setting for public repositories, so it goes away with a change to private
};

/** The button "Report a vulnerability". The GitHub provider has no resource for it. */
export class PrivateReporting extends pulumi.dynamic.Resource {
  constructor(name: string, inputs: { owner: pulumi.Input<string>; repository: pulumi.Input<string> }) {
    super(provider, name, inputs);
  }
}
