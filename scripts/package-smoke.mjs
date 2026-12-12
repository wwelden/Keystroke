// Exercise the package as a consumer outside the repository's module graph.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json'));
const registry = process.argv.includes('--registry');
const keep = process.argv.includes('--keep');
const name = process.env.NPM_PACKAGE || '@keystroke-dry-run/keystroke';
assert.match(name, /^@[a-z0-9][a-z0-9-]*\/keystroke$/);
if (registry || keep) {
    assert(process.env.NPM_PACKAGE && name !== '@keystroke-dry-run/keystroke', 'Set a verified NPM_PACKAGE');
    assert.equal(process.env.GITHUB_REF, 'refs/tags/v' + pkg.version, 'Tag must match the release version');
}

const temp = mkdtempSync(join(tmpdir(), 'keystroke-'));
const run = (cwd, cmd, args, input) => execFileSync(cmd, args, { cwd, input, encoding: 'utf8' });
try {
    let spec = name + '@' + pkg.version;
    if (!registry) {
        const stage = join(temp, 'stage');
        cpSync('dist', join(stage, 'dist'), { recursive: true });
        for (const file of ['README.md', 'LICENSE']) cpSync(file, join(stage, file));
        // Preserve the GitHub package name in the working tree.
        const { scripts, devDependencies, ...manifest } = pkg;
        writeFileSync(join(stage, 'package.json'), JSON.stringify({ ...manifest, name }, null, 2));
        const [packed] = JSON.parse(run(stage, 'npm', ['pack', '--json', '--ignore-scripts']));
        spec = join(stage, packed.filename);
        run(stage, 'npm', ['publish', spec, '--dry-run', '--ignore-scripts', '--access=public', '--loglevel=error']);
    }

    writeFileSync(join(temp, 'package.json'), '{"private":true,"type":"module"}');
    run(temp, 'npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', '--no-save', spec]);
    const source = `
        import { compile } from '${name}';
        import { convert } from '${name}/convert';
        import { htmlToLatexBodyOnly } from '${name}/html';
        import { latexToHtmlBodyOnly } from '${name}/latex';
        const html = compile('# Hello');
        if (html !== '<h1>Hello</h1>\\n') throw Error(html);
        const tex = htmlToLatexBodyOnly('<b>Hello</b>');
        if (convert(tex, { from: 'latex', to: 'html', bodyOnly: true }) !== latexToHtmlBodyOnly(tex)) throw Error(tex);
        if (latexToHtmlBodyOnly(tex) !== '<strong>Hello</strong>') throw Error(tex);
    `;
    writeFileSync(join(temp, 'consumer.mts'), source);
    run(temp, process.execPath, [resolve('node_modules/typescript/bin/tsc'), '--strict', '--noEmit',
        '--module', 'NodeNext', '--target', 'ES2020', 'consumer.mts']);
    run(temp, process.execPath, ['--input-type=module', '-e', source]);
    assert.equal(run(temp, 'node_modules/.bin/keystroke', ['-'], '# Hello'), '<h1>Hello</h1>\n');
    if (keep) cpSync(spec, 'release.tgz');
    console.log('Verified ESM, declarations, both converters and CLI for', spec);
} finally {
    rmSync(temp, { recursive: true, force: true });
}
