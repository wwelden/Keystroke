import type * as Ast from './Ast.js';
import { DocumentNode, FootnoteNode, FootnoteReferenceNode } from './Ast.js';
import { TableCellNode, MarkdownNode, ImageNode, LinkNode, CodeBlockNode, MathNode, SuperscriptNode, SubscriptNode } from './Ast.js';
interface RenderNodeMap {
    DOCUMENT: DocumentNode;
    HEADER1: Ast.Header1Node;
    HEADER2: Ast.Header2Node;
    HEADER3: Ast.Header3Node;
    HEADER4: Ast.Header4Node;
    HEADER5: Ast.Header5Node;
    HEADER6: Ast.Header6Node;
    PARAGRAPH: Ast.ParagraphNode;
    ORDERED_LIST: Ast.ListNode;
    UNORDERED_LIST: Ast.ListNode;
    LIST_ITEM: Ast.ListItemNode;
    CHECKLIST: Ast.ChecklistNode;
    CHECKLIST_CHECKED: Ast.ChecklistCheckedNode;
    BLOCKQUOTE: Ast.BlockquoteNode;
    HORIZONTAL_RULE: Ast.HorizontalRuleNode;
    TEXT: Ast.TextNode;
    INLINE_CODE: Ast.InlineCodeNode;
    CODE_BLOCK: CodeBlockNode;
    LINK: LinkNode;
    IMAGE: ImageNode;
    ITALIC: Ast.ItalicNode;
    STRIKETHROUGH: Ast.StrikethroughNode;
    BOLD: Ast.BoldNode;
    SPACE: Ast.SpaceNode;
    TAB: Ast.TabNode;
    NEWLINE: Ast.NewlineNode;
    DISPLAY_MATH: Ast.DisplayMathNode;
    MATH: MathNode;
    SUPERSCRIPT: SuperscriptNode;
    SUBSCRIPT: SubscriptNode;
    TABLE: Ast.TableNode;
    TABLE_ROW: Ast.TableRowNode;
    TABLE_CELL: TableCellNode;
    FOOTNOTE: FootnoteNode;
    FOOTNOTE_REFERENCE: FootnoteReferenceNode;
}
export interface RenderContext<T extends MarkdownNode> {
    node: T;
    /** Render child nodes with this invocation's overrides. */
    renderChildren(): string;
    /** Use the built-in renderer for this node, retaining overrides below it. */
    renderDefault(): string;
}
export type RendererOverrides = {
    [K in keyof RenderNodeMap]?: (context: RenderContext<RenderNodeMap[K]>) => string;
};
export interface RenderOptions {
    /** Add stable IDs derived from heading text. */
    headingIds?: boolean;
    /** Append an accessible permalink to each heading. Implies headingIds. */
    headingAnchors?: boolean;
    /** Callback results are trusted HTML. */
    renderers?: RendererOverrides;
}
export declare class Renderer {
    private readonly options;
    constructor(options?: RenderOptions);
    render(node: MarkdownNode): string;
}
export {};
