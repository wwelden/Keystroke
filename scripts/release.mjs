// Prepare a reviewable version bump. This command never tags or publishes.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();

export function plan(version, commits) {
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Expected a stable version');
    const [major, minor, patch] = version.split('.').map(Number);
    const groups = { 'Breaking changes': [], Features: [], Fixes: [], Other: [] };
    for (const commit of commits) {
        const [subject] = commit.split('\n');
        const group = /^\w+(?:\([^)]+\))?!: |^BREAKING[ -]CHANGE: /m.test(commit)
            ? 'Breaking changes' : /^feat(?:\([^)]+\))?: /.test(subject)
            ? 'Features' : /^fix(?:\([^)]+\))?: /.test(subject) ? 'Fixes' : 'Other';
        groups[group].push('- ' + subject);
    }
    if (!commits.length) throw Error('No changes since the last release');
    const next = groups['Breaking changes'].length ? [major + 1, 0, 0]
        : groups.Features.length ? [major, minor + 1, 0] : [major, minor, patch + 1];
    const sections = Object.entries(groups).filter(([, items]) => items.length)
        .map(([title, items]) => '### ' + title + '\n\n' + items.join('\n'));
    return { version: next.join('.'), notes: sections.join('\n\n') + '\n' };
}

function prepare() {
    const { version } = JSON.parse(readFileSync('package.json'));
    const tag = 'v' + version;
    // The repository started at 1.1.0 without a release tag.
    const base = version === '1.1.0' && !git('tag', '--list', tag)
        ? '86614deda98c08360098d06c17fa679ad81514da' : 'refs/tags/' + tag;
    git('merge-base', '--is-ancestor', base, 'HEAD');
    const log = git('log', '--no-merges', '--format=%B%x00', base + '..HEAD');
    const release = plan(version, log.split('\0').map(s => s.trim()).filter(Boolean));
    const entry = '## v' + release.version + '\n\n' + release.notes;
    console.log(entry);
    if (!process.argv.includes('--write')) return;
    if (git('status', '--porcelain')) throw Error('Prepare on a clean release branch');
    const previous = existsSync('CHANGELOG.md') ? readFileSync('CHANGELOG.md', 'utf8') : '';
    execFileSync('npm', ['version', release.version, '--no-git-tag-version', '--ignore-scripts']);
    writeFileSync('CHANGELOG.md', entry + (previous ? '\n' + previous : ''));
    writeFileSync('RELEASE.md', release.notes);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) prepare();
