/** @module keystroke/latex */
import { RenderOptions } from './Renderer.js';
import { DocumentNode } from './Ast.js';
export { Lexer } from './Lexer.js';
export { Parser } from './Parser.js';
export { Renderer, getDefaultCSS } from './Renderer.js';
export type { RenderOptions } from './Renderer.js';
export { Token, TokenType, newToken, newTokenWithValue, newTokenWithOptions } from './Token.js';
export type { Node, RenderContext } from './Ast.js';
export { LaTeXNode, DocumentNode, SectionNode, TextNode, ParagraphNode, CommandNode, EnvironmentNode, ItemNode, TableRowNode, TableCellNode, MathNode, CommentNode, } from './Ast.js';
export interface ParseResult {
    document: DocumentNode;
    errors: string[];
}
/**
 * Converts LaTeX to a full HTML document. Without options this uses the
 * document's built-in template (Go: LaTeXToHTML); with options it behaves like
 * latexToHtmlWithOptions.
 */
export declare function latexToHtml(input: string, options?: RenderOptions): string;
/** Converts LaTeX to HTML without the document wrapper. */
export declare function latexToHtmlBodyOnly(input: string): string;
/** Converts LaTeX to HTML with custom options. */
export declare function latexToHtmlWithOptions(input: string, options: RenderOptions): string;
/** Converts LaTeX to a full HTML document that loads MathJax. */
export declare function latexToHtmlWithMathJax(input: string): string;
/** Parses LaTeX and returns the AST together with any parse errors. */
export declare function parseLatex(input: string): ParseResult;
/** Reusable LaTeX -> HTML converter. */
export declare class Converter {
    private renderer;
    constructor();
    convert(input: string): string;
    convertWithOptions(input: string, options: RenderOptions): string;
    convertBodyOnly(input: string): string;
    convertWithMathJax(input: string): string;
    /** Parses LaTeX and returns the AST for further processing. */
    convertToAST(input: string): DocumentNode;
    /** Renders an AST to a full HTML document. */
    renderAST(doc: DocumentNode): string;
}
export declare function sectionToH1(text: string): string;
export declare function subsectionToH2(text: string): string;
export declare function subsubsectionToH3(text: string): string;
export declare function textbfToStrong(text: string): string;
export declare function textitToEm(text: string): string;
export declare function textttToCode(text: string): string;
export declare function hrefToLink(url: string, text: string): string;
/** Standard HTML rendering options. */
export declare function defaultOptions(): RenderOptions;
/** Minimal HTML rendering options (body only). */
export declare function minimalOptions(): RenderOptions;
/** Options suitable for academic documents. */
export declare function academicOptions(title: string): RenderOptions;
