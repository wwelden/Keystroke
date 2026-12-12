# Releasing Keystroke

The [unscoped npm name](https://www.npmjs.com/package/keystroke) belongs to
another project. Keep the repository variable `NPM_PACKAGE` unset until the
owner confirms a scope and authorizes publishing. The GitHub install keeps
the name `keystroke`. Only the staged registry package uses a scoped name.

## Prepare a release PR

1. Fetch tags and start a clean branch from current main with full history.
   Run `bun install --frozen-lockfile` and `bun run release:plan`.
   The planner reads non-merge commits since the current version tag.
   For the untagged 1.1.0 baseline it starts at the library packaging commit.
   A conventional commit with `!` or a `BREAKING CHANGE:` footer selects
   major, a `feat` selects minor, and other changes select patch.
2. Run `bun run release:plan --write`. Review the version in both manifests,
   the new changelog section and the generated GitHub notes in `RELEASE.md`.
   Check for breaking changes that commit messages missed. Edit the notes
   for readers and submit these files in a release PR.
3. Run `bun run build && bun run release:check`. This runs a publish dry run
   and installs the tarball in a temporary project. It checks ESM imports,
   declarations, both converters and the executable. The default scope is
   a placeholder. Repeat with the approved `NPM_PACKAGE` before releasing.
4. After review and passing CI, create a draft GitHub release for the merged
   commit using the matching `vX.Y.Z` tag and `RELEASE.md` as its body.
   Verify the target and notes before publishing the GitHub release.
   GitHub users can pin `bun add github:wwelden/Keystroke#vX.Y.Z`.

## Enable npm only after authorization

Use a public package named `@scope/keystroke`. Verify the npm account with
`npm whoami`, check scope permissions and inspect `npm owner ls "$NPM_PACKAGE"`
for an existing package. A registry 404 alone does not establish ownership.

If initial publication requires bootstrapping, keep the repository variable
unset. An authorized maintainer with npm write access and 2FA can run the
following from the reviewed release tag after the full CI suite passes.
Export the approved package name locally first. Stop before the publish
command unless the owner has explicitly authorized this version.

```sh
set -e
export GITHUB_REF="refs/tags/$(git describe --tags --exact-match)"
bun install --frozen-lockfile
bun run build
bun run coverage
node scripts/package-smoke.mjs --keep
npm publish ./release.tgz --access public --ignore-scripts --registry=https://registry.npmjs.org
node scripts/package-smoke.mjs --registry
```

For subsequent releases, configure an [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/)
for `wwelden/Keystroke`, workflow `publish.yml`, environment `npm`.
Protect release tags and require a maintainer's approval on the GitHub
`npm` environment. Set the repository variable `NPM_PACKAGE` last.
The workflow uses Node 24 and needs npm 11.5.1 or newer. Only the publish
job receives OIDC permission. It downloads the exact tarball tested by CI.

Publishing a stable GitHub release starts the workflow. Verify the tag,
commit, package name and CI results before approving the environment.
The last job installs the exact registry version in a fresh directory.
After the first successful smoke test, add the verified install command
to the README, keeping the GitHub alternative. Use an npm alias to preserve
existing imports, e.g. `npm install keystroke@npm:@scope/keystroke@X.Y.Z`.

## Recovery

Remove the repository variable to disable future runs and cancel any
pending approvals. If publishing fails, check the registry for the exact
version before retrying. If it exists, rerun only the clean install check
after registry propagation. For defective releases, deprecate the affected
version, restore the previous working dist-tag where appropriate and submit
a corrected version through review. Never move a published Git tag or reuse
a published npm version.
