import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { compile } from '../src/index';
import { USAGE, compileFile, defaultOutputDir, main, resolveInputPath } from '../src/cli';

const REPO_ROOT = path.resolve(__dirname, '..');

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

        it('throws when the input file does not exist', () => {
            expect(() => compileFile(path.join(tmpDir, 'missing.md'), tmpDir)).toThrow();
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
