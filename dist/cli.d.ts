export declare const USAGE = "Usage: keystroke <file.md> [output-dir]";
/** Output directory used when none is given: `<cwd>/output`. */
export declare function defaultOutputDir(cwd?: string): string;
/** Resolves the CLI's path argument against the caller's working directory. */
export declare function resolveInputPath(arg: string, cwd?: string): string;
/**
 * Compiles a Markdown file to `<outputDir>/<name>.html` and returns the output path.
 * Throws instead of overwriting the input file (e.g. `keystroke page.html .`,
 * or an output that is a link to the input).
 */
export declare function compileFile(inputPath: string, outputDir?: string): string;
/**
 * Runs the CLI with `argv` (`[input, outputDir?]`, both relative to `cwd`)
 * and returns its exit code.
 */
export declare function main(argv: string[], cwd?: string): number;
