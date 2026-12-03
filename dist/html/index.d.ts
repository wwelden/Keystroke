import { RenderOptions } from "./Renderer.js";
import { DocumentNode } from "./Ast.js";
export { Lexer } from "./Lexer.js";
export { Parser } from "./Parser.js";
export { Renderer } from "./Renderer.js";
export type { RenderOptions } from "./Renderer.js";
export { Token, TokenType, newToken, newTokenWithAttributes } from "./Token.js";
export type { Attributes } from "./Token.js";
export * from "./Ast.js";
export interface ParseResult {
    document: DocumentNode;
    errors: string[];
}
export declare function parseHtml(input: string): ParseResult;
/**
 * Converts HTML to a complete LaTeX document (with preamble).
 * When `options` is given, rendering is controlled by those options instead
 * (equivalent to htmlToLatexWithOptions).
 */
export declare function htmlToLatex(input: string, options?: RenderOptions): string;
export declare function htmlToLatexBodyOnly(input: string): string;
export declare function htmlToLatexWithOptions(input: string, options: RenderOptions): string;
export declare class Converter {
    private renderer;
    convert(input: string): string;
    convertWithOptions(input: string, options: RenderOptions): string;
    convertBodyOnly(input: string): string;
    convertToAST(input: string): DocumentNode;
    renderAST(doc: DocumentNode): string;
}
export declare function h1ToSection(text: string): string;
export declare function h2ToSubsection(text: string): string;
export declare function h3ToSubsubsection(text: string): string;
export declare function boldToTextbf(text: string): string;
export declare function italicToTextit(text: string): string;
export declare function codeToTexttt(text: string): string;
export declare function linkToHref(url: string, text: string): string;
