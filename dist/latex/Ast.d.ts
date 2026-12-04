import { TokenType } from './Token.js';
/** Options that change how nodes render to HTML. */
export interface RenderContext {
    /**
     * Emit math as delimited TeX text (\(...\) and \[...\]) instead of
     * <code> elements, so MathJax finds and typesets it. MathJax skips
     * <code> contents and only scans text for its configured delimiters.
     */
    mathDelimiters?: boolean;
}
export interface Node {
    tokenLiteral(): string;
    toString(): string;
    renderHTML(ctx?: RenderContext): string;
}
/** Base class for all LaTeX nodes (Go: LaTeXNode). */
export declare class LaTeXNode implements Node {
    type: TokenType;
    content: string;
    children: Node[];
    constructor(type: TokenType, content?: string, children?: Node[]);
    tokenLiteral(): string;
    toString(): string;
    renderHTML(_ctx?: RenderContext): string;
    protected renderChildrenHTML(ctx?: RenderContext): string;
}
/** Root LaTeX document. */
export declare class DocumentNode extends LaTeXNode {
    documentClass: string;
    packages: string[];
    constructor(children: Node[]);
    renderHTML(ctx?: RenderContext): string;
}
/** \section, \subsection, ... */
export declare class SectionNode extends LaTeXNode {
    level: number;
    title: string;
    constructor(level: number, title: string);
    renderHTML(ctx?: RenderContext): string;
}
/** Plain text content. */
export declare class TextNode extends LaTeXNode {
    text: string;
    constructor(text: string);
    renderHTML(): string;
}
/** A paragraph of inline content, ended in the source by a blank line. */
export declare class ParagraphNode extends LaTeXNode {
    constructor(children: Node[]);
    renderHTML(ctx?: RenderContext): string;
}
/** LaTeX commands with content: \textbf{}, \href{}{}, \\, \hrule, ... */
export declare class CommandNode extends LaTeXNode {
    command: string;
    value: string;
    options: string;
    constructor(type: TokenType, command: string, value: string, options: string);
    renderHTML(ctx?: RenderContext): string;
}
/** \begin{env} ... \end{env} */
export declare class EnvironmentNode extends LaTeXNode {
    environment: string;
    options: string;
    /** The number a \setcounter gave the first \item of an enumerate. */
    start?: number;
    constructor(type: TokenType, environment: string, options: string);
    renderHTML(ctx?: RenderContext): string;
}
/** \item inside a list environment. */
export declare class ItemNode extends LaTeXNode {
    /** The number a \setcounter gave an \item after the first of an enumerate. */
    value?: number;
    constructor();
    renderHTML(ctx?: RenderContext): string;
}
/** A table row; rows are separated by \\, cells by &. */
export declare class TableRowNode extends LaTeXNode {
    cells: Node[];
    constructor();
    renderHTML(ctx?: RenderContext): string;
}
/** A table cell. */
export declare class TableCellNode extends LaTeXNode {
    isHeader: boolean;
    constructor(isHeader: boolean);
    renderHTML(ctx?: RenderContext): string;
}
/** $...$ or $$...$$ */
export declare class MathNode extends LaTeXNode {
    isDisplay: boolean;
    constructor(content: string, isDisplay: boolean);
    renderHTML(ctx?: RenderContext): string;
}
/** % comment */
export declare class CommentNode extends LaTeXNode {
    comment: string;
    constructor(comment: string);
    renderHTML(): string;
}
export declare function htmlEscape(s: string): string;
/** Extracts the language from lstlisting options like "language=go" or "language = go". */
export declare function extractLanguage(options: string): string;
