// Tests for the published library surface: package.json exports, the built
// dist/ entry points, browser safety of the core entry, and output stability.
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as keystroke from '../src/index';
import {
    compile,
    compileMarkdown,
    parse,
    render,
    tokenize,
    DocumentNode,
    Header1Node,
    BoldNode,
    Token,
    TokenType,
} from '../src/index';

const ROOT = path.resolve(__dirname, '..');
const FIXTURES = path.join(ROOT, 'tests', 'test-files');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

// The Markdown fixtures, with HTML captured from compileMarkdown on main before
// the library split (tests/test-files/expected/<name>.html).
const fixtures = fs
    .readdirSync(FIXTURES)
    .filter(name => name.endsWith('.md'))
    .sort()
    .map(name => ({
        name,
        markdown: fs.readFileSync(path.join(FIXTURES, name), 'utf8'),
        expected: fs.readFileSync(path.join(FIXTURES, 'expected', name.replace(/\.md$/, '.html')), 'utf8'),
    }));

// Runs an ES module script with Node from the repo root, so `keystroke`,
// `keystroke/html` and `keystroke/latex` resolve through package.json
// "exports" (package self-reference), exactly as they do for a consumer.
function runNodeModule(source: string): string {
    const result = spawnSync('node', ['--input-type=module', '-e', source], { cwd: ROOT, encoding: 'utf8' });
    if (result.status !== 0) {
        throw new Error(`node exited ${result.status}: ${result.stderr}`);
    }
    return result.stdout;
}

// Follows every relative import/export from `entry` and returns the files in
// the graph plus every non-relative specifier they reference.
function importGraph(entry: string): { files: string[]; external: string[] } {
    const files = new Set<string>();
    const external = new Set<string>();
    const pending = [entry];
    const specifier = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)['"]([^'"]+)['"]/g;
    while (pending.length > 0) {
        const file = pending.pop()!;
        if (files.has(file)) continue;
        files.add(file);
        for (const match of fs.readFileSync(file, 'utf8').matchAll(specifier)) {
            const spec = match[1];
            if (!spec.startsWith('.')) {
                external.add(spec);
                continue;
            }
            let target = path.resolve(path.dirname(file), spec);
            // src/ imports `./Foo.js`, which is `./Foo.ts` on disk.
            if (!fs.existsSync(target) && target.endsWith('.js')) target = target.replace(/\.js$/, '.ts');
            expect(fs.existsSync(target)).toBe(true);
            pending.push(target);
        }
    }
    return { files: [...files].sort(), external: [...external].sort() };
}

describe('package.json', () => {
    const targets: [string, string][] = Object.entries(pkg.exports as Record<string, string | Record<string, string>>)
        .flatMap(([subpath, target]) =>
            typeof target === 'string'
                ? [[subpath, target] as [string, string]]
                : Object.values(target).map(file => [subpath, file] as [string, string])
        );

    it('exposes the core entry and the direct and unified converters as subpaths', () => {
        expect(Object.keys(pkg.exports)).toEqual(['.', './html', './latex', './convert', './package.json']);
        expect(pkg.type).toBe('module');
        expect(pkg.sideEffects).toBe(false);
        expect(pkg.main).toBe(pkg.exports['.'].default);
        expect(pkg.types).toBe(pkg.exports['.'].types);
        expect(pkg.files).toEqual(['dist']);
    });

    it.each(targets)('%s -> %s exists', (_subpath, file) => {
        expect(fs.existsSync(path.join(ROOT, file))).toBe(true);
    });

    // For TypeScript consumers on legacy `moduleResolution: node10`, which ignores "exports".
    it('typesVersions maps each subpath to the same declarations as exports', () => {
        const subpaths = Object.keys(pkg.exports).filter(key => key !== '.' && key !== './package.json');
        expect(pkg.typesVersions['*']).toEqual(
            Object.fromEntries(subpaths.map(key => [key.slice(2), [pkg.exports[key].types]]))
        );
    });

    it('bin points at the built CLI', () => {
        expect(fs.existsSync(path.join(ROOT, pkg.bin.keystroke))).toBe(true);
    });

    // The LICENSE file is the license; the metadata that tooling reads must name the same one (#145).
    it('license matches the LICENSE file, and the lockfile agrees', () => {
        const title = fs.readFileSync(path.join(ROOT, 'LICENSE'), 'utf8').split('\n')[0].trim();
        const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
        expect(title).toBe('MIT License');
        expect(pkg.license).toBe('MIT');
        expect(lock.packages[''].license).toBe(pkg.license);
    });
});

describe('entry points resolve in Node ESM', () => {
    it('imports keystroke, keystroke/html and keystroke/latex by package name', () => {
        const out = JSON.parse(
            runNodeModule(`
                import * as core from 'keystroke';
                import * as html from 'keystroke/html';
                import * as latex from 'keystroke/latex';
                const doc = core.parse('# Hi');
                console.log(JSON.stringify({
                    core: ['parse', 'render', 'compile', 'tokenize', 'compileMarkdown',
                           'Lexer', 'Parser', 'Renderer', 'Token', 'TokenType', 'DocumentNode', 'Header1Node']
                        .filter(name => core[name] === undefined),
                    compiled: core.compile('# Hi **there**'),
                    isDocument: doc instanceof core.DocumentNode && doc.children[0] instanceof core.Header1Node,
                    html: html.htmlToLatexBodyOnly('<p><b>bold</b></p>'),
                    latex: latex.latexToHtmlBodyOnly('\\\\textbf{bold}'),
                }));
            `)
        );
        expect(out.core).toEqual([]);
        expect(out.compiled).toBe(compile('# Hi **there**'));
        expect(out.isDocument).toBe(true);
        expect(out.html).toContain('\\textbf{bold}');
        expect(out.latex).toContain('<strong>bold</strong>');
    });
});

describe('browser safety', () => {
    const entries = [
        ['core', 'src/index.ts', 'dist/index.js'],
        ['html', 'src/html/index.ts', 'dist/html/index.js'],
        ['latex', 'src/latex/index.ts', 'dist/latex/index.js'],
        ['convert', 'src/convert/index.ts', 'dist/convert/index.js'],
    ];

    it.each(['src/index.ts', 'dist/index.js'])('%s excludes converter modules', entry => {
        const { files } = importGraph(path.join(ROOT, entry));
        for (const file of files) {
            expect(['convert', 'html', 'latex']).not.toContain(path.relative(ROOT, file).split(path.sep)[1]);
        }
    });

    describe.each(entries)('%s entry', (_name, source, built) => {
        it.each([source, built])('%s imports nothing outside the package (no fs, path, ...)', entry => {
            const graph = importGraph(path.join(ROOT, entry));
            expect(graph.external).toEqual([]);
            expect(graph.files.map(f => path.relative(ROOT, f))).not.toEqual(
                expect.arrayContaining([expect.stringMatching(/(cli|bin)\.(ts|js)$/)])
            );
            for (const file of graph.files) {
                const text = fs.readFileSync(file, 'utf8');
                expect({ file, nodeGlobals: text.match(/\b(process|__dirname|__filename|Buffer)\b/g) }).toEqual({
                    file,
                    nodeGlobals: null,
                });
            }
        });
    });

    it('bundles each entry with `bun build --target browser`', () => {
        const outdir = fs.mkdtempSync(path.join(os.tmpdir(), 'keystroke-browser-'));
        try {
            const result = spawnSync(
                'bun',
                ['build', ...entries.map(([, , built]) => built), '--target', 'browser', '--outdir', outdir],
                { cwd: ROOT, encoding: 'utf8' }
            );
            expect(result.error).toBeUndefined();
            expect(result.stderr).not.toMatch(/error/i);
            expect(result.status).toBe(0);
        } finally {
            fs.rmSync(outdir, { recursive: true, force: true });
        }
    });
});

describe('core API', () => {
    it('exports parse, render, compile, tokenize, the AST classes and Token/TokenType', () => {
        for (const name of ['parse', 'render', 'compile', 'tokenize', 'Lexer', 'Parser', 'Renderer', 'Token']) {
            expect(typeof (keystroke as Record<string, unknown>)[name]).toBe('function');
        }
        expect(TokenType.HEADER1).toBe('HEADER1');
        expect(keystroke.MarkdownNode).toBeDefined();
        expect(keystroke.CodeBlockNode).toBeDefined();
    });

    it('parse returns a DocumentNode built from the exported AST classes', () => {
        const doc = parse('# Title\n**bold**');
        expect(doc).toBeInstanceOf(DocumentNode);
        expect(doc.children[0]).toBeInstanceOf(Header1Node);
        expect(doc.children[1].children.some(child => child instanceof BoldNode)).toBe(true);
    });

    it('tokenize returns the whole stream ending in one EOF', () => {
        const tokens = tokenize('hi');
        expect(tokens.every(token => token instanceof Token)).toBe(true);
        expect(tokens.map(token => token.type)).toEqual([TokenType.TEXT, TokenType.EOF]);
    });

    it('keeps compileMarkdown as an alias of compile', () => {
        expect(compileMarkdown).toBe(compile);
    });
});

describe('legacy paragraph mode matches the pre-split compiler', () => {
    it('has fixtures to compare', () => {
        expect(fixtures.map(f => f.name)).toEqual(['file1.md', 'function.md', 'link.md', 'nested.md']);
    });

    it.each(fixtures)('src: $name', ({ markdown, expected }) => {
        expect(compile(markdown, { paragraphs: false })).toBe(expected);
        expect(render(parse(markdown, { paragraphs: false }))).toBe(expected);
    });

    it('dist: every fixture', () => {
        const outputs = JSON.parse(
            runNodeModule(`
                import { compile } from 'keystroke';
                console.log(JSON.stringify(${JSON.stringify(fixtures.map(f => f.markdown))}.map(md => compile(md, { paragraphs: false }))));
            `)
        );
        expect(outputs).toEqual(fixtures.map(f => f.expected));
    });
});
