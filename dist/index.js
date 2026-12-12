/** @module keystroke */
// Public library entry point: Markdown -> HTML.
//
// This module (and everything it imports) must stay free of Node built-ins
// such as `fs` and `path` so it can be bundled for the browser. The file-based
// CLI lives in `cli.ts`; tests/library.test.ts enforces this.
import { Lexer } from './Lexer.js';
import { Parser } from './Parser.js';
import { Renderer } from './Renderer.js';
import { TokenType } from './Token.js';
export { Lexer } from './Lexer.js';
export { Parser } from './Parser.js';
export { Renderer } from './Renderer.js';
export { Token, TokenType } from './Token.js';
export * from './Ast.js';
export { outline } from './Headings.js';
export function analyze(markdown, options) {
    const parser = new Parser(new Lexer(markdown, undefined, options));
    const ast = parser.parse(options);
    return { ast, diagnostics: parser.getDiagnostics() };
}
export function parse(markdown, options) {
    return new Parser(new Lexer(markdown, undefined, options)).parse(options);
}
export function render(ast, options) {
    return new Renderer(options).render(ast);
}
export function compile(markdown, options) {
    return render(parse(markdown, options), options);
}
export function tokenize(markdown, options) {
    const lexer = new Lexer(markdown, undefined, options);
    const tokens = [];
    let token;
    do {
        token = lexer.nextToken();
        tokens.push(token);
    } while (token.type !== TokenType.EOF);
    return tokens;
}
/** @deprecated Use `compile`. Kept for callers of the pre-1.1 API. */
export const compileMarkdown = compile;
