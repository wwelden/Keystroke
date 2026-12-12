/** @module keystroke/html */
import { Lexer } from "./Lexer.js";
import { Parser } from "./Parser.js";
import { Renderer } from "./Renderer.js";
export { Lexer } from "./Lexer.js";
export { Parser } from "./Parser.js";
export { Renderer } from "./Renderer.js";
export { Token, TokenType, newToken, newTokenWithAttributes } from "./Token.js";
export * from "./Ast.js";
// Parses HTML and returns the AST along with any parser errors
export function parseHtml(input) {
    const parser = new Parser(new Lexer(input));
    const document = parser.parseDocument();
    return { document, errors: parser.getErrors() };
}
/**
 * Converts HTML to a complete LaTeX document (with preamble).
 * When `options` is given, rendering is controlled by those options instead
 * (equivalent to htmlToLatexWithOptions).
 */
export function htmlToLatex(input, options) {
    if (options !== undefined) {
        return htmlToLatexWithOptions(input, options);
    }
    return new Renderer().renderDocument(parseHtml(input).document);
}
// Converts HTML to LaTeX without document preamble
export function htmlToLatexBodyOnly(input) {
    return new Renderer().renderBodyOnly(parseHtml(input).document);
}
// Converts HTML to LaTeX with custom options
export function htmlToLatexWithOptions(input, options) {
    return new Renderer().renderWithOptions(parseHtml(input).document, options);
}
// Reusable HTML to LaTeX converter
export class Converter {
    constructor() {
        this.renderer = new Renderer();
    }
    convert(input) {
        return htmlToLatex(input);
    }
    convertWithOptions(input, options) {
        return htmlToLatexWithOptions(input, options);
    }
    convertBodyOnly(input) {
        return htmlToLatexBodyOnly(input);
    }
    convertToAST(input) {
        return parseHtml(input).document;
    }
    renderAST(doc) {
        return this.renderer.renderDocument(doc);
    }
}
// Quick conversion functions for common use cases
export function h1ToSection(text) {
    return "\\section{" + text + "}";
}
export function h2ToSubsection(text) {
    return "\\subsection{" + text + "}";
}
export function h3ToSubsubsection(text) {
    return "\\subsubsection{" + text + "}";
}
export function boldToTextbf(text) {
    return "\\textbf{" + text + "}";
}
export function italicToTextit(text) {
    return "\\textit{" + text + "}";
}
export function codeToTexttt(text) {
    return "\\texttt{" + text + "}";
}
export function linkToHref(url, text) {
    return "\\href{" + url + "}{" + text + "}";
}
