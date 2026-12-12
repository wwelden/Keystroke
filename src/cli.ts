// Compile Markdown to an HTML file or stdout.
// Node-only (uses fs/path), so it is deliberately not part of the library
// entry point. `bin.ts` runs it; the functions are exported for tests.
import * as fs from 'fs';
import * as path from 'path';
import { compile } from './index.js';

export const USAGE = `Usage: keystroke <file.md> [output-dir]
       keystroke <file.md> -
       keystroke -

Use - for UTF-8 stdin or stdout. Reading stdin always writes HTML to stdout.`;

/** Output directory used when none is given: `<cwd>/output`. */
export function defaultOutputDir(cwd: string = process.cwd()): string {
    return path.join(cwd, 'output');
}

/** Resolves the CLI's path argument against the caller's working directory. */
export function resolveInputPath(arg: string, cwd: string = process.cwd()): string {
    return path.resolve(cwd, arg);
}

/**
 * Whether writing `outputPath` would write the input file: the two are the
 * same path, or the output already exists as a hard link or symlink to the
 * input. An output that doesn't exist yet can only match by path.
 */
function isSameFile(inputPath: string, outputPath: string): boolean {
    if (path.resolve(outputPath) === path.resolve(inputPath)) {
        return true;
    }
    // statSync follows symlinks, so one device + inode comparison covers both
    // link kinds. BigInt stats keep 64-bit inode numbers exact.
    try {
        const output = fs.statSync(outputPath, { bigint: true });
        const input = fs.statSync(inputPath, { bigint: true });
        // Same test as Node's own fs.cp: a filesystem that reports no inode
        // numbers (0) can't tell files apart, so it never counts as a match.
        return Boolean(output.ino && output.dev) && input.dev === output.dev && input.ino === output.ino;
    } catch {
        // An output that can't be stat'ed (most often: there is none yet) is
        // not a reachable link to the input, and an input that can't be is
        // reported by the read in compileFile.
        return false;
    }
}

/**
 * Compiles a Markdown file to `<outputDir>/<name>.html` and returns the output path.
 * Throws instead of overwriting the input file (e.g. `keystroke page.html .`,
 * or an output that is a link to the input).
 */
export function compileFile(inputPath: string, outputDir: string = defaultOutputDir()): string {
    const outputPath = path.join(outputDir, `${path.basename(inputPath, path.extname(inputPath))}.html`);
    if (isSameFile(inputPath, outputPath)) {
        throw new Error(`refusing to overwrite the input file with its output (${outputPath})`);
    }
    const markdownInput = fs.readFileSync(inputPath, 'utf8');
    const htmlOutput = compile(markdownInput);
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(outputPath, htmlOutput);
    return outputPath;
}

/** Runs the CLI with paths relative to cwd and returns its exit code. */
export function main(argv: string[], cwd: string = process.cwd()): number {
    if (argv.some(arg => arg === '-h' || arg === '--help')) {
        console.log(USAGE);
        return 0;
    }
    const [inputArg, outputArg] = argv;
    const stdin = inputArg === '-';
    const invalidArg = (arg: string) => !arg || (arg !== '-' && arg.startsWith('-'));
    if (!inputArg || argv.length > 2 || argv.some(invalidArg)
        || (stdin && outputArg !== undefined && outputArg !== '-')) {
        console.error(USAGE);
        return 1;
    }
    const inputPath = stdin ? 0 : resolveInputPath(inputArg, cwd);
    try {
        if (inputPath === 0 || outputArg === '-') {
            process.stdout.write(compile(fs.readFileSync(inputPath, 'utf8')));
            return 0;
        }
        const outputDir = outputArg ? path.resolve(cwd, outputArg) : defaultOutputDir(cwd);
        const outputPath = compileFile(inputPath, outputDir);
        console.log(`HTML file generated successfully at: ${outputPath}`);
        return 0;
    } catch (error) {
        console.error(`Error compiling ${stdin ? 'stdin' : inputPath}: ${error instanceof Error ? error.message : error}`);
        return 1;
    }
}
