import { Node, DocumentNode } from "./Ast.js";
export interface RenderOptions {
    includeDocumentClass?: boolean;
    includePackages?: boolean;
    customPackages?: string[];
    documentClass?: string;
}
export declare class Renderer {
    render(node: Node | null | undefined): string;
    renderToString(node: Node | null | undefined): string;
    private renderChildren;
    renderDocument(doc: DocumentNode | null | undefined): string;
    renderWithCustomPreamble(doc: DocumentNode | null | undefined, preamble: string): string;
    renderBodyOnly(doc: DocumentNode | null | undefined): string;
    renderWithOptions(doc: DocumentNode | null | undefined, options?: RenderOptions): string;
    cleanOutput(latex: string): string;
}
