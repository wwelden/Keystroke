import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { compile } from '../src/index';
import { USAGE, compileFile, defaultOutputDir, main, resolveInputPath } from '../src/cli';

const REPO_ROOT = path.resolve(__dirname, '..');

// Ways an existing output path can name the same file as another path.
const LINK_KINDS: [string, (target: string, linkPath: string) => void][] = [
    ['hard link', (target, linkPath) => fs.linkSync(target, linkPath)],
    ['symlink', (target, linkPath) => fs.symlinkSync(target, linkPath)],
];

describe('CLI', () => {
    let tmpDir: string;

    beforeEach(() => {
        tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'keystroke-cli-'));
    });

    afterEach(() => {
        jest.restoreAllMocks();
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    describe('resolveInputPath', () => {
        it('resolves a relative argument against the working directory', () => {
            expect(resolveInputPath('./notes.md', '/home/user/docs')).toBe(
                path.resolve('/home/user/docs', 'notes.md')
            );
            expect(resolveInputPath('sub/notes.md', '/home/user/docs')).toBe(
                path.resolve('/home/user/docs', 'sub', 'notes.md')
            );
        });

        it('keeps an absolute argument as-is', () => {
            const absolute = path.resolve('/tmp', 'notes.md');
            expect(resolveInputPath(absolute, '/home/user/docs')).toBe(absolute);
        });
    });

    describe('compileFile', () => {
        it('compiles a Markdown file to <outputDir>/<name>.html', () => {
            const inputPath = path.join(tmpDir, 'notes.md');
            fs.writeFileSync(inputPath, '# Notes\n');
            const outputDir = path.join(tmpDir, 'out');

            const outputPath = compileFile(inputPath, outputDir);

            expect(outputPath).toBe(path.join(outputDir, 'notes.html'));
            expect(fs.readFileSync(outputPath, 'utf8')).toBe(compile('# Notes\n'));
            expect(fs.readFileSync(outputPath, 'utf8')).toContain('<h1>Notes</h1>');
        });

        it.each([
            ['page.html', '.'],
            ['output/page.html', 'output'],
        ])('refuses to overwrite its input (%s into %s)', (input, outDir) => {
            const inputPath = path.join(tmpDir, input);
            fs.mkdirSync(path.dirname(inputPath), { recursive: true });
            fs.writeFileSync(inputPath, '<p>keep me</p>');

            expect(() => compileFile(inputPath, path.join(tmpDir, outDir))).toThrow(/refusing to overwrite/);
            expect(fs.readFileSync(inputPath, 'utf8')).toBe('<p>keep me</p>');
        });

        it.each(LINK_KINDS)('refuses to overwrite its input through an output that is a %s to it', (_kind, link) => {
            const inputPath = path.join(tmpDir, 'notes.md');
            fs.writeFileSync(inputPath, '# keep me\n');
            const outputDir = path.join(tmpDir, 'out');
            fs.mkdirSync(outputDir);
            link(inputPath, path.join(outputDir, 'notes.html'));

            expect(() => compileFile(inputPath, outputDir)).toThrow(/refusing to overwrite/);
            expect(fs.readFileSync(inputPath, 'utf8')).toBe('# keep me\n');
        });

        it('refuses to overwrite its input through an output directory that is a symlink to its own', () => {
            const inputPath = path.join(tmpDir, 'page.html');
            fs.writeFileSync(inputPath, '<p>keep me</p>');
            fs.symlinkSync(tmpDir, path.join(tmpDir, 'out'));

            expect(() => compileFile(inputPath, path.join(tmpDir, 'out'))).toThrow(/refusing to overwrite/);
            expect(fs.readFileSync(inputPath, 'utf8')).toBe('<p>keep me</p>');
        });

        it('still replaces an existing output that is a different file', () => {
            const inputPath = path.join(tmpDir, 'notes.md');
            fs.writeFileSync(inputPath, '# v1\n');
            const outputDir = path.join(tmpDir, 'out');
            compileFile(inputPath, outputDir);

            fs.writeFileSync(inputPath, '# v2\n');
            const outputPath = compileFile(inputPath, outputDir);

            expect(fs.readFileSync(outputPath, 'utf8')).toBe(compile('# v2\n'));
            expect(fs.readFileSync(inputPath, 'utf8')).toBe('# v2\n');
        });

        it.each(LINK_KINDS)('still writes through an output that is a %s to some other file', (_kind, link) => {
            const inputPath = path.join(tmpDir, 'notes.md');
            fs.writeFileSync(inputPath, '# Notes\n');
            const otherPath = path.join(tmpDir, 'published.html');
            fs.writeFileSync(otherPath, 'old');
            const outputDir = path.join(tmpDir, 'out');
            fs.mkdirSync(outputDir);
            link(otherPath, path.join(outputDir, 'notes.html'));

            compileFile(inputPath, outputDir);

            expect(fs.readFileSync(otherPath, 'utf8')).toBe(compile('# Notes\n'));
            expect(fs.readFileSync(inputPath, 'utf8')).toBe('# Notes\n');
        });

        describe('with stat results from a mocked filesystem', () => {
            // Every path gets the same stat result, so only its inode number
            // decides. Spy on the real module: `import * as fs` is a read-only view.
            const statAs = (ino: number) =>
                jest.spyOn(jest.requireActual('fs'), 'statSync').mockReturnValue({ dev: BigInt(7), ino: BigInt(ino) });
            let inputPath: string;
            let outputPath: string;

            beforeEach(() => {
                inputPath = path.join(tmpDir, 'notes.md');
                fs.writeFileSync(inputPath, '# Notes\n');
                outputPath = compileFile(inputPath, path.join(tmpDir, 'out'));
                fs.writeFileSync(outputPath, 'stale');
            });

            it('refuses when the input and the output report the same device and inode', () => {
                statAs(9);

                expect(() => compileFile(inputPath, path.dirname(outputPath))).toThrow(/refusing to overwrite/);
                expect(fs.readFileSync(outputPath, 'utf8')).toBe('stale');
            });

            it('still replaces the output on a filesystem that reports no inode numbers', () => {
                statAs(0);

                compileFile(inputPath, path.dirname(outputPath));

                expect(fs.readFileSync(outputPath, 'utf8')).toBe(compile('# Notes\n'));
                expect(fs.readFileSync(inputPath, 'utf8')).toBe('# Notes\n');
            });
        });

        it('throws when the input file does not exist', () => {
            expect(() => compileFile(path.join(tmpDir, 'missing.md'), tmpDir)).toThrow();
        });

        it('reports the missing input, not the output, when only the output exists', () => {
            fs.writeFileSync(path.join(tmpDir, 'missing.html'), 'stale');

            expect(() => compileFile(path.join(tmpDir, 'src', 'missing.md'), tmpDir)).toThrow(/ENOENT.*open.*missing\.md/);
            expect(fs.readFileSync(path.join(tmpDir, 'missing.html'), 'utf8')).toBe('stale');
        });

        it('reports the missing input, not the output, when the output cannot be checked', () => {
            const outputDir = path.join(tmpDir, 'out');
            fs.mkdirSync(outputDir);
            fs.symlinkSync('missing.html', path.join(outputDir, 'missing.html')); // a symlink loop

            expect(() => compileFile(path.join(tmpDir, 'missing.md'), outputDir)).toThrow(/ENOENT.*open.*missing\.md/);
        });
    });

    describe('main', () => {
        beforeEach(() => {
            jest.spyOn(console, 'log').mockImplementation(() => {});
            jest.spyOn(console, 'error').mockImplementation(() => {});
        });

        it('writes to <cwd>/output by default, resolving the path from the cwd', () => {
            fs.mkdirSync(path.join(tmpDir, 'docs'));
            fs.writeFileSync(path.join(tmpDir, 'docs', 'notes.md'), '**bold**\n');

            expect(main(['docs/notes.md'], tmpDir)).toBe(0);
            expect(defaultOutputDir(tmpDir)).toBe(path.join(tmpDir, 'output'));
            expect(fs.readFileSync(path.join(tmpDir, 'output', 'notes.html'), 'utf8')).toContain('<b>bold</b>');
        });

        it('writes to the output directory given as the second argument', () => {
            fs.writeFileSync(path.join(tmpDir, 'notes.md'), '# Hi\n');

            expect(main(['notes.md', 'site'], tmpDir)).toBe(0);
            expect(fs.readFileSync(path.join(tmpDir, 'site', 'notes.html'), 'utf8')).toBe(compile('# Hi\n'));
        });

        it('prints usage and returns 1 when no path is given', () => {
            expect(main([], tmpDir)).toBe(1);
            expect(console.error).toHaveBeenCalledWith(USAGE);
            expect(fs.existsSync(path.join(tmpDir, 'output'))).toBe(false);
        });

        it.each([['--help'], ['-h'], ['notes.md', '--help']])('prints usage and returns 0 for %p', (...argv) => {
            expect(main(argv, tmpDir)).toBe(0);
            expect(console.log).toHaveBeenCalledWith(USAGE);
        });

        it.each([
            ['an unknown flag', ['-v']],
            ['a flag after the path', ['notes.md', '--out']],
            ['more than two arguments (an unquoted glob)', ['a.md', 'b.md', 'c.md']],
        ])('prints usage and returns 1 for %s without writing anything', (_label, argv) => {
            fs.writeFileSync(path.join(tmpDir, 'a.md'), '# a\n');

            expect(main(argv, tmpDir)).toBe(1);
            expect(console.error).toHaveBeenCalledWith(USAGE);
            expect(fs.readdirSync(tmpDir)).toEqual(['a.md']);
        });

        it('returns 1 without touching the input when it would overwrite it', () => {
            fs.writeFileSync(path.join(tmpDir, 'page.html'), '<p>keep me</p>');

            expect(main(['page.html', '.'], tmpDir)).toBe(1);
            expect(console.error).toHaveBeenCalledWith(expect.stringContaining('refusing to overwrite'));
            expect(fs.readFileSync(path.join(tmpDir, 'page.html'), 'utf8')).toBe('<p>keep me</p>');
        });

        it.each(LINK_KINDS)('returns 1 without touching the input when the output is a %s to it', (_kind, link) => {
            fs.writeFileSync(path.join(tmpDir, 'a.md'), '# keep me\n');
            fs.mkdirSync(path.join(tmpDir, 'out'));
            link(path.join(tmpDir, 'a.md'), path.join(tmpDir, 'out', 'a.html'));

            expect(main(['a.md', 'out'], tmpDir)).toBe(1);
            expect(console.error).toHaveBeenCalledWith(expect.stringContaining('refusing to overwrite'));
            expect(console.log).not.toHaveBeenCalled();
            expect(fs.readFileSync(path.join(tmpDir, 'a.md'), 'utf8')).toBe('# keep me\n');
        });

        it('returns 1 and reports the resolved path when the file is missing', () => {
            expect(main(['missing.md'], tmpDir)).toBe(1);
            expect(console.error).toHaveBeenCalledWith(
                expect.stringContaining(path.join(tmpDir, 'missing.md'))
            );
        });
    });

    describe.each([
        ['bun src/bin.ts', 'bun', path.join(REPO_ROOT, 'src', 'bin.ts')],
        ['node dist/bin.js (the published bin)', 'node', path.join(REPO_ROOT, 'dist', 'bin.js')],
    ])('%s', (_label, runtime, script) => {
        it.each(['', '# Café 東京 🌍\n', '**hello**', 'é'.repeat(40000)])(
            'writes exactly the compiled HTML for stdin case %#', input => {
                const result = spawnSync(runtime, [script, '-'], { cwd: tmpDir, input, encoding: 'utf8' });
                expect(result.status).toBe(0);
                expect(result.stderr).toBe('');
                expect(result.stdout).toBe(compile(input));
                expect(fs.readdirSync(tmpDir)).toEqual([]);
            }
        );

        it('writes a file to stdout without a status message or output directory', () => {
            const input = '# Notes 📖';
            fs.writeFileSync(path.join(tmpDir, 'notes.md'), input);
            const result = spawnSync(runtime, [script, 'notes.md', '-'], { cwd: tmpDir, encoding: 'utf8' });
            expect(result.status).toBe(0);
            expect(result.stderr).toBe('');
            expect(result.stdout).toBe(compile(input));
            expect(fs.readdirSync(tmpDir)).toEqual(['notes.md']);
        });

        it.each([
            ['-', 'site', 'Usage:'],
            ['--unknown', '-', 'Usage:'],
            ['missing.md', '-', 'missing.md'],
        ])('reports errors only on stderr for %s %s', (input, output, message) => {
            const result = spawnSync(runtime, [script, input, output], { cwd: tmpDir, encoding: 'utf8' });
            expect(result.status).toBe(1);
            expect(result.stdout).toBe('');
            expect(result.stderr).toContain(message);
            expect(fs.readdirSync(tmpDir)).toEqual([]);
        });

        it('compiles the path given relative to the cwd into <cwd>/output', () => {
            fs.writeFileSync(path.join(tmpDir, 'notes.md'), '# From the bin\n');

            const result = spawnSync(runtime, [script, 'notes.md'], { cwd: tmpDir, encoding: 'utf8' });

            expect(result.error).toBeUndefined();
            expect(result.stderr).toBe('');
            expect(result.status).toBe(0);
            expect(fs.readFileSync(path.join(tmpDir, 'output', 'notes.html'), 'utf8')).toBe(
                compile('# From the bin\n')
            );
        });

        it.each(LINK_KINDS)('exits 1 and leaves the source untouched when the output is a %s to it', (_kind, link) => {
            fs.writeFileSync(path.join(tmpDir, 'a.md'), '# keep me\n');
            fs.mkdirSync(path.join(tmpDir, 'out'));
            link(path.join(tmpDir, 'a.md'), path.join(tmpDir, 'out', 'a.html'));

            const result = spawnSync(runtime, [script, 'a.md', 'out'], { cwd: tmpDir, encoding: 'utf8' });

            expect(result.error).toBeUndefined();
            expect(result.status).toBe(1);
            expect(result.stdout).toBe('');
            expect(result.stderr).toContain('refusing to overwrite');
            expect(fs.readFileSync(path.join(tmpDir, 'a.md'), 'utf8')).toBe('# keep me\n');
        });

        it('exits 1 and reports the resolved path when the file is missing', () => {
            const result = spawnSync(runtime, [script, 'missing.md'], { cwd: tmpDir, encoding: 'utf8' });

            expect(result.error).toBeUndefined();
            expect(result.status).toBe(1);
            expect(result.stderr).toContain(path.join(fs.realpathSync(tmpDir), 'missing.md'));
        });
    });

    it('dist/bin.js is executable and starts with a node shebang', () => {
        const bin = path.join(REPO_ROOT, 'dist', 'bin.js');
        expect(fs.readFileSync(bin, 'utf8').startsWith('#!/usr/bin/env node\n')).toBe(true);
        expect(fs.statSync(bin).mode & 0o111).not.toBe(0);
    });
});
