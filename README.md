# pulumi-github

The [Parareal-Systems](https://github.com/Parareal-Systems) organization as code: its repositories and their settings, with [Pulumi](https://www.pulumi.com/).

## Change something

1. Edit [`repositories.yaml`](repositories.yaml) on a branch and open a pull request. The pipeline tests it and says how many things would change.
2. Merge it. The pipeline changes them.

A new entry makes a new repository. Taking an entry out stops the pipeline: repositories are protected, and are never deleted from here. To let one go, first run `./run.sh state unprotect <urn> --yes`; it is then archived, not deleted.

**What is covered:** each repository's visibility, description, homepage, topics, features (issues, wiki, projects, discussions), branch clean-up, whether it is a template, GitHub Pages with its domain, and whether it is archived. Public ones always get private vulnerability reporting, the button **Report a vulnerability**. Not covered: the organization's own settings, members, branch rules, secrets and packages.

## Set by hand: packages

GitHub has no API for the visibility of packages (container images and Helm charts), so Pulumi can't set it. An owner does, on the website:

1. **Which kinds are allowed:** [organization settings, **Packages**](https://github.com/organizations/Parareal-Systems/settings/packages), **Package Creation**. Public, private and internal are all on.
2. **Each new package** starts private. To let everyone pull it: the [package](https://github.com/orgs/Parareal-Systems/packages), **Package settings**, **Change visibility**, **Public**. GitHub doesn't let a public package become private again.

A package of a private repository stays private.

## Give a site a domain

The order matters: with the domain set before its DNS, the site can't be reached.

1. **DNS first,** at Cloudflare, as "DNS only" (grey cloud), or GitHub may fail to make the certificate:
   - `parareal.systems`: `A` records to 185.199.108.153, 185.199.109.153, 185.199.110.153 and 185.199.111.153
   - `www` or any other name under it: a `CNAME` to `parareal-systems.github.io`
2. **Then the repository's entry:** `domain: parareal.systems`, beside `pages: true`. Change `homepage` too.
3. **Run that repository's site pipeline again.** Until then the new address can answer 404, and the old one leads there.
4. **When GitHub has made the certificate,** which takes minutes to a day: `forceHttps: true`. Before that it fails.

**Check the site after every change to its entry.** Two faults of the GitHub provider (6.15.1) can leave it without its domain while the run is green:

- When another Pages setting changes and `domain` doesn't, such as in step 4, GitHub removes the domain.
- When a run fails on the domain, Pulumi notes it as set all the same, and doesn't try again.

Both are put right by hand, with the values from the entry, and then step 3 again:

    gh api -X PUT repos/Parareal-Systems/<repository>/pages -f cname=<domain> -f build_type=workflow
    gh api -X PUT repos/Parareal-Systems/<repository>/pages -f cname=<domain> -f build_type=workflow -F https_enforced=true

The domain of `parareal-systems.github.io` counts for every project's site: they move to `parareal.systems/<repository>/`, and the old addresses lead there. A project only needs a `domain` of its own for an address like `parley.parareal.systems`, and then has to be built for `/` instead of `/<repository>/`.

What a page keeps in the browser stays with its old address. People with worlds in the table-top-assistant workshop have to download them before the move.

## The private half

`state/` is a submodule with the private repository `pulumi-github-state`. It has Pulumi's state, the stack's settings, the list of private repositories and the whole output of the pipeline's runs. The public logs show numbers only, because the output names private repositories.

[`run.sh`](run.sh) always works on the newest state, whichever commit the submodule points to, and saves the state when it is done. A branch called `lock` there keeps two runs from working at the same time. Don't call `pulumi up` yourself: the state would not be saved.

## Run it yourself

You need Node 24 or later, the [Pulumi CLI](https://www.pulumi.com/docs/install/), `gh` signed in as an owner, and the stack's passphrase.

    git clone --recurse-submodules https://github.com/Parareal-Systems/pulumi-github.git
    cd pulumi-github && npm ci
    export PULUMI_CONFIG_PASSPHRASE=...
    ./run.sh preview

Changes to the private list are committed and pushed in `state/` first. They take effect with the next run; start one under **Actions > Pulumi > Run workflow**.

Tests need neither the submodule nor a login: `npm test`.
