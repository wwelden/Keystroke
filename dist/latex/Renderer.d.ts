import { Node, DocumentNode, RenderContext } from './Ast.js';
/** Configurable rendering options. Omitted fields behave like Go zero values. */
export interface RenderOptions {
    includeDoctype?: boolean;
    includeStyle?: boolean;
    customCSS?: string;
    title?: string;
    language?: string;
    bodyOnly?: boolean;
    /** Emit math as \(...\) / \[...\] text for MathJax instead of <code>. */
    mathDelimiters?: boolean;
}
export declare class Renderer {
    render(node: Node | null | undefined, ctx?: RenderContext): string;
    renderToString(node: Node | null | undefined): string;
    /** Renders a complete LaTeX document to HTML. */
    renderDocument(doc: DocumentNode | null | undefined): string;
    /** Renders only the document body content without the HTML wrapper. */
    renderBodyOnly(doc: DocumentNode | null | undefined, ctx?: RenderContext): string;
    renderWithOptions(doc: DocumentNode | null | undefined, options: RenderOptions): string;
    /** Renders with MathJax support for mathematical expressions. */
    renderWithMathJax(doc: DocumentNode | null | undefined): string;
    /** Collapses triple newlines and trims surrounding whitespace. */
    cleanOutput(html: string): string;
}
export declare function getDefaultCSS(): string;
