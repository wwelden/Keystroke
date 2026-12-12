/** @module keystroke */
// Public library entry point: Markdown -> HTML.
//
// This module (and everything it imports) must stay free of Node built-ins
// such as `fs` and `path` so it can be bundled for the browser. The file-based
// CLI lives in `cli.ts`; tests/library.test.ts enforces this.
import { Lexer, type ParseOptions } from './Lexer.js';
import { type Diagnostic, Parser } from './Parser.js';
import { Renderer, type RenderOptions } from './Renderer.js';
import { DocumentNode, MarkdownNode } from './Ast.js';
import { Token, TokenType } from './Token.js';

export { Lexer, type ParseOptions } from './Lexer.js';
export { type Diagnostic, Parser } from './Parser.js';
export { Renderer, type RenderOptions, type RendererOverrides, type RenderContext } from './Renderer.js';
export { Token, TokenType } from './Token.js';
export type { SourcePosition, SourceRange } from './Token.js';
export * from './Ast.js';
export { outline, type OutlineEntry, type OutlineOptions } from './Headings.js';

export interface AnalysisResult {
    ast: DocumentNode;
    diagnostics: Diagnostic[];
}

/** Parse once and report recoverable Markdown warnings alongside the AST. */
export function analyze(markdown: string): AnalysisResult;
export function analyze(markdown: string, options?: ParseOptions): AnalysisResult;
export function analyze(markdown: string, options?: ParseOptions): AnalysisResult {
    const parser = new Parser(new Lexer(markdown, undefined, options));
    const ast = parser.parse(options);
    return { ast, diagnostics: parser.getDiagnostics() };
}

/** Parses Markdown into an AST whose root is a `DocumentNode`. */
export function parse(markdown: string): DocumentNode;
export function parse(markdown: string, options?: ParseOptions): DocumentNode;
export function parse(markdown: string, options?: ParseOptions): DocumentNode {
    return new Parser(new Lexer(markdown, undefined, options)).parse(options);
}

/** Renders a Markdown AST (or any node within one) to an HTML string. */
export function render(ast: MarkdownNode): string;
export function render(ast: MarkdownNode, options?: RenderOptions): string;
export function render(ast: MarkdownNode, options?: RenderOptions): string {
    return new Renderer(options).render(ast);
}

export type CompileOptions = ParseOptions & RenderOptions;

/** Compiles Markdown to HTML. Equivalent to `render(parse(markdown, options), options)`. */
export function compile(markdown: string): string;
export function compile(markdown: string, options?: CompileOptions): string;
export function compile(markdown: string, options?: CompileOptions): string {
    return render(parse(markdown, options), options);
}

/**
 * Returns the full token stream for `markdown`, ending with a single EOF token.
 * Useful for debugging and syntax highlighting.
 */
export function tokenize(markdown: string): Token[];
export function tokenize(markdown: string, options?: ParseOptions): Token[];
export function tokenize(markdown: string, options?: ParseOptions): Token[] {
    const lexer = new Lexer(markdown, undefined, options);
    const tokens: Token[] = [];
    let token: Token;
    do {
        token = lexer.nextToken();
        tokens.push(token);
    } while (token.type !== TokenType.EOF);
    return tokens;
}

/** @deprecated Use `compile`. Kept for callers of the pre-1.1 API. */
export const compileMarkdown = compile;
