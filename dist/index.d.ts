import { DocumentNode, MarkdownNode } from './Ast.js';
import { Token } from './Token.js';
export { Lexer } from './Lexer.js';
export { Parser } from './Parser.js';
export { Renderer } from './Renderer.js';
export { Token, TokenType } from './Token.js';
export type { SourcePosition, SourceRange } from './Token.js';
export * from './Ast.js';
/** Parses Markdown into an AST whose root is a `DocumentNode`. */
export declare function parse(markdown: string): DocumentNode;
/** Renders a Markdown AST (or any node within one) to an HTML string. */
export declare function render(ast: MarkdownNode): string;
/** Compiles Markdown to HTML. Equivalent to `render(parse(markdown))`. */
export declare function compile(markdown: string): string;
/**
 * Returns the full token stream for `markdown`, ending with a single EOF token.
 * Useful for debugging and syntax highlighting.
 */
export declare function tokenize(markdown: string): Token[];
/** @deprecated Use `compile`. Kept for callers of the pre-1.1 API. */
export declare const compileMarkdown: typeof compile;
