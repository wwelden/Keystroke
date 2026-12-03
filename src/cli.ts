// File-based CLI: compiles a Markdown file to `<outputDir>/<name>.html`.
// Node-only (uses fs/path), so it is deliberately not part of the library
// entry point. `bin.ts` runs it; the functions are exported for tests.
import * as fs from 'fs';
import * as path from 'path';
import { compile } from './index.js';

export const USAGE = 'Usage: keystroke <file.md> [output-dir]';

/** Output directory used when none is given: `<cwd>/output`. */
export function defaultOutputDir(cwd: string = process.cwd()): string {
    return path.join(cwd, 'output');
}

/** Resolves the CLI's path argument against the caller's working directory. */
export function resolveInputPath(arg: string, cwd: string = process.cwd()): string {
    return path.resolve(cwd, arg);
}

/**
 * Compiles a Markdown file to `<outputDir>/<name>.html` and returns the output path.
 * Throws instead of overwriting the input file (e.g. `keystroke page.html .`).
 */
export function compileFile(inputPath: string, outputDir: string = defaultOutputDir()): string {
    const outputPath = path.join(outputDir, `${path.basename(inputPath, path.extname(inputPath))}.html`);
    if (path.resolve(outputPath) === path.resolve(inputPath)) {
        throw new Error(`refusing to overwrite the input file with its output (${outputPath})`);
    }
    const markdownInput = fs.readFileSync(inputPath, 'utf8');
    const htmlOutput = compile(markdownInput);
    fs.mkdirSync(outputDir, { recursive: true });
    fs.writeFileSync(outputPath, htmlOutput);
    return outputPath;
}

/**
 * Runs the CLI with `argv` (`[input, outputDir?]`, both relative to `cwd`)
 * and returns its exit code.
 */
export function main(argv: string[], cwd: string = process.cwd()): number {
    if (argv.some(arg => arg === '-h' || arg === '--help')) {
        console.log(USAGE);
        return 0;
    }
    // Reject unknown flags and extra arguments (e.g. an unquoted `*.md` glob)
    // rather than treating the second file as the output directory.
    if (argv.length === 0 || argv.length > 2 || argv.some(arg => arg.startsWith('-'))) {
        console.error(USAGE);
        return 1;
    }
    const [inputArg, outputArg] = argv;
    const inputPath = resolveInputPath(inputArg, cwd);
    const outputDir = outputArg ? path.resolve(cwd, outputArg) : defaultOutputDir(cwd);
    try {
        const outputPath = compileFile(inputPath, outputDir);
        console.log(`HTML file generated successfully at: ${outputPath}`);
        return 0;
    } catch (error) {
        console.error(`Error compiling ${inputPath}: ${error instanceof Error ? error.message : error}`);
        return 1;
    }
}
