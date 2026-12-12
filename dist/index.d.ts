/** @module keystroke */
import { type ParseOptions } from './Lexer.js';
import { type Diagnostic } from './Parser.js';
import { type RenderOptions } from './Renderer.js';
import { DocumentNode, MarkdownNode } from './Ast.js';
import { Token } from './Token.js';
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
export declare function analyze(markdown: string): AnalysisResult;
export declare function analyze(markdown: string, options?: ParseOptions): AnalysisResult;
/** Parses Markdown into an AST whose root is a `DocumentNode`. */
export declare function parse(markdown: string): DocumentNode;
export declare function parse(markdown: string, options?: ParseOptions): DocumentNode;
/** Renders a Markdown AST (or any node within one) to an HTML string. */
export declare function render(ast: MarkdownNode): string;
export declare function render(ast: MarkdownNode, options?: RenderOptions): string;
export type CompileOptions = ParseOptions & RenderOptions;
/** Compiles Markdown to HTML. Equivalent to `render(parse(markdown, options), options)`. */
export declare function compile(markdown: string): string;
export declare function compile(markdown: string, options?: CompileOptions): string;
/**
 * Returns the full token stream for `markdown`, ending with a single EOF token.
 * Useful for debugging and syntax highlighting.
 */
export declare function tokenize(markdown: string): Token[];
export declare function tokenize(markdown: string, options?: ParseOptions): Token[];
/** @deprecated Use `compile`. Kept for callers of the pre-1.1 API. */
export declare const compileMarkdown: typeof compile;
