import { DocumentNode, MarkdownNode } from './Ast.js';
export interface OutlineEntry {
    level: number;
    label: string;
    /** Heading ID without the leading #. */
    target: string;
}
export interface OutlineOptions {
    minDepth?: number;
    maxDepth?: number;
}
/** Allocate IDs before filtering so every outline uses the same targets. */
export declare function indexHeadings(root: MarkdownNode): Map<MarkdownNode, OutlineEntry>;
/** Return headings in document order without filling in skipped levels. */
export declare function outline(document: DocumentNode, options?: OutlineOptions): OutlineEntry[];
