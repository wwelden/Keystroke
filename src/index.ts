// Public library entry point: Markdown -> HTML.
//
// This module (and everything it imports) must stay free of Node built-ins
// such as `fs` and `path` so it can be bundled for the browser. The file-based
// CLI lives in `cli.ts`; tests/library.test.ts enforces this.
import { Lexer } from './Lexer.js';
import { Parser } from './Parser.js';
import { Renderer } from './Renderer.js';
import { DocumentNode, MarkdownNode } from './Ast.js';
import { Token, TokenType } from './Token.js';

export { Lexer } from './Lexer.js';
export { Parser } from './Parser.js';
export { Renderer } from './Renderer.js';
export { Token, TokenType } from './Token.js';
export type { SourcePosition, SourceRange } from './Token.js';
export * from './Ast.js';

/** Parses Markdown into an AST whose root is a `DocumentNode`. */
export function parse(markdown: string): DocumentNode {
    return new Parser(new Lexer(markdown)).parse();
}

/** Renders a Markdown AST (or any node within one) to an HTML string. */
export function render(ast: MarkdownNode): string {
    return new Renderer().render(ast);
}

/** Compiles Markdown to HTML. Equivalent to `render(parse(markdown))`. */
export function compile(markdown: string): string {
    return render(parse(markdown));
}

/**
 * Returns the full token stream for `markdown`, ending with a single EOF token.
 * Useful for debugging and syntax highlighting.
 */
export function tokenize(markdown: string): Token[] {
    const lexer = new Lexer(markdown);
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
