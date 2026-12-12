/** @module keystroke/latex */
// Public API of the LaTeX -> HTML converter.
// Ported from the Go package keystroke/latek (latex_to_html.go).
import { Lexer } from './Lexer.js';
import { Parser } from './Parser.js';
import { Renderer } from './Renderer.js';
export { Lexer } from './Lexer.js';
export { Parser } from './Parser.js';
export { Renderer, getDefaultCSS } from './Renderer.js';
export { Token, TokenType, newToken, newTokenWithValue, newTokenWithOptions } from './Token.js';
export { LaTeXNode, DocumentNode, SectionNode, TextNode, ParagraphNode, CommandNode, EnvironmentNode, ItemNode, TableRowNode, TableCellNode, MathNode, CommentNode, } from './Ast.js';
function parse(input) {
    return new Parser(new Lexer(input));
}
/**
 * Converts LaTeX to a full HTML document. Without options this uses the
 * document's built-in template (Go: LaTeXToHTML); with options it behaves like
 * latexToHtmlWithOptions.
 */
export function latexToHtml(input, options) {
    const doc = parse(input).parseDocument();
    const renderer = new Renderer();
    if (options !== undefined) {
        return renderer.renderWithOptions(doc, options);
    }
    return renderer.renderDocument(doc);
}
/** Converts LaTeX to HTML without the document wrapper. */
export function latexToHtmlBodyOnly(input) {
    return new Renderer().renderBodyOnly(parse(input).parseDocument());
}
/** Converts LaTeX to HTML with custom options. */
export function latexToHtmlWithOptions(input, options) {
    return new Renderer().renderWithOptions(parse(input).parseDocument(), options);
}
/** Converts LaTeX to a full HTML document that loads MathJax. */
export function latexToHtmlWithMathJax(input) {
    return new Renderer().renderWithMathJax(parse(input).parseDocument());
}
/** Parses LaTeX and returns the AST together with any parse errors. */
export function parseLatex(input) {
    const parser = parse(input);
    const document = parser.parseDocument();
    return { document, errors: parser.getErrors() };
}
/** Reusable LaTeX -> HTML converter. */
export class Converter {
    constructor() {
        this.renderer = new Renderer();
    }
    convert(input) {
        return latexToHtml(input);
    }
    convertWithOptions(input, options) {
        return latexToHtmlWithOptions(input, options);
    }
    convertBodyOnly(input) {
        return latexToHtmlBodyOnly(input);
    }
    convertWithMathJax(input) {
        return latexToHtmlWithMathJax(input);
    }
    /** Parses LaTeX and returns the AST for further processing. */
    convertToAST(input) {
        return parse(input).parseDocument();
    }
    /** Renders an AST to a full HTML document. */
    renderAST(doc) {
        return this.renderer.renderDocument(doc);
    }
}
// Quick conversion functions for common LaTeX commands.
//
// NOTE: faithful to Go, these do NOT HTML-escape their input. The Go helper
// `htmlEscape` in latex_to_html.go delegates to Renderer.CleanOutput (collapse
// triple newlines + trim) rather than to an escaper.
function quickClean(s) {
    return new Renderer().cleanOutput(s);
}
export function sectionToH1(text) {
    return '<h1>' + quickClean(text) + '</h1>';
}
export function subsectionToH2(text) {
    return '<h2>' + quickClean(text) + '</h2>';
}
export function subsubsectionToH3(text) {
    return '<h3>' + quickClean(text) + '</h3>';
}
export function textbfToStrong(text) {
    return '<strong>' + quickClean(text) + '</strong>';
}
export function textitToEm(text) {
    return '<em>' + quickClean(text) + '</em>';
}
export function textttToCode(text) {
    return '<code>' + quickClean(text) + '</code>';
}
export function hrefToLink(url, text) {
    return '<a href="' + quickClean(url) + '">' + quickClean(text) + '</a>';
}
// Predefined rendering options. These are functions (as in Go) so callers get
// a fresh object they can mutate.
/** Standard HTML rendering options. */
export function defaultOptions() {
    return {
        includeDoctype: true,
        includeStyle: true,
        title: 'LaTeX Document',
        language: 'en',
        bodyOnly: false,
    };
}
/** Minimal HTML rendering options (body only). */
export function minimalOptions() {
    return {
        includeDoctype: false,
        includeStyle: false,
        bodyOnly: true,
    };
}
/** Options suitable for academic documents. */
export function academicOptions(title) {
    return {
        includeDoctype: true,
        includeStyle: true,
        title,
        language: 'en',
        customCSS: `
.theorem, .lemma, .proof {
    margin: 1em 0;
    padding: 1em;
    border-left: 4px solid #007acc;
    background-color: #f0f8ff;
}

.theorem-title, .lemma-title {
    font-weight: bold;
    margin-bottom: 0.5em;
}

.proof::after {
    content: "∎";
    float: right;
}

.equation {
    text-align: center;
    margin: 1em 0;
}`,
        bodyOnly: false,
    };
}
