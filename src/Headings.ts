import { DocumentNode, HeaderNode, MarkdownNode } from './Ast.js';
import { TokenType } from './Token.js';
import type { FootnoteReferenceNode, ImageNode, LinkNode, SubscriptNode, SuperscriptNode } from './Ast.js';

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

// Markdown text is rendered literally, including angle brackets and entities.
function visibleText(node: MarkdownNode): string {
    switch (node.type) {
        case TokenType.SPACE:
        case TokenType.TAB: return ' ';
        case TokenType.TEXT: return node.value;
        case TokenType.IMAGE: return (node as ImageNode).alt;
        case TokenType.FOOTNOTE_REFERENCE: return String((node as FootnoteReferenceNode).number);
        case TokenType.SUBSCRIPT:
        case TokenType.SUPERSCRIPT: return (node as SubscriptNode | SuperscriptNode).text;
        case TokenType.LINK:
            if (!node.children.length) return (node as LinkNode).text;
            break;
    }
    return node.children.map(visibleText).join('');
}

/** Allocate IDs before filtering so every outline uses the same targets. */
export function indexHeadings(root: MarkdownNode): Map<MarkdownNode, OutlineEntry> {
    const entries = new Map<MarkdownNode, OutlineEntry>();
    const used = new Set<string>();
    const next = new Map<string, number>();
    if (root instanceof DocumentNode) {
        for (const note of root.footnotes) {
            used.add(`fn-${note.number}`);
            for (let i = 1; i <= note.references; i++) used.add(`fnref-${note.number}-${i}`);
        }
    }
    for (const node of root instanceof HeaderNode ? [root] : root.children) {
        if (!(node instanceof HeaderNode)) continue;
        const label = visibleText(node).trim().replace(/\s+/g, ' ');
        const base = label.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
            .replace(/^-|-$/g, '') || 'section';
        let target = base;
        let suffix = next.get(base) ?? 2;
        while (used.has(target)) target = `${base}-${suffix++}`;
        next.set(base, suffix);
        used.add(target);
        entries.set(node, { level: node.level, label, target });
    }
    return entries;
}

/** Return headings in document order without filling in skipped levels. */
export function outline(document: DocumentNode, options: OutlineOptions = {}): OutlineEntry[] {
    const { minDepth = 1, maxDepth = 6 } = options;
    return [...indexHeadings(document).values()].filter(({ level }) => level >= minDepth && level <= maxDepth);
}
