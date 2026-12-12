import { SourceRange, Token, TokenType } from "./Token.js";
export declare abstract class MarkdownNode {
    type: TokenType;
    value: string;
    range?: SourceRange;
    constructor(type: TokenType, value: string);
    children: MarkdownNode[];
}
export declare abstract class HeaderNode extends MarkdownNode {
    type: TokenType.HEADER1 | TokenType.HEADER2 | TokenType.HEADER3 | TokenType.HEADER4 | TokenType.HEADER5 | TokenType.HEADER6;
    value: string;
    level: number;
    text: string;
    constructor(type: TokenType.HEADER1 | TokenType.HEADER2 | TokenType.HEADER3 | TokenType.HEADER4 | TokenType.HEADER5 | TokenType.HEADER6, value: string, level: number, text?: string, children?: MarkdownNode[]);
}
export declare class Header1Node extends HeaderNode {
    constructor(token: Token);
}
export declare class Header2Node extends HeaderNode {
    constructor(token: Token);
}
export declare class Header3Node extends HeaderNode {
    constructor(token: Token);
}
export declare class Header4Node extends HeaderNode {
    constructor(token: Token);
}
export declare class Header5Node extends HeaderNode {
    constructor(token: Token);
}
export declare class Header6Node extends HeaderNode {
    constructor(token: Token);
}
export declare class ParagraphNode extends MarkdownNode {
    text: string;
    constructor(token: Token, text: string);
}
export type TableAlignment = 'left' | 'right' | 'center' | null;
export declare class TableNode extends MarkdownNode {
    constructor();
}
export declare class TableRowNode extends MarkdownNode {
    header: boolean;
    constructor(header: boolean);
}
export declare class TableCellNode extends MarkdownNode {
    header: boolean;
    alignment: TableAlignment;
    constructor(header: boolean, alignment: TableAlignment);
}
export declare class ListNode extends MarkdownNode {
    ordered: boolean;
    items: ListRelatedNode[];
    constructor(token: Token, ordered: boolean, items?: ListRelatedNode[]);
}
export declare abstract class ListRelatedNode extends MarkdownNode {
    type: TokenType.LIST_ITEM | TokenType.CHECKLIST | TokenType.CHECKLIST_CHECKED;
    value: string;
    text: string;
    constructor(type: TokenType.LIST_ITEM | TokenType.CHECKLIST | TokenType.CHECKLIST_CHECKED, value: string, text: string);
}
export declare class ListItemNode extends ListRelatedNode {
    constructor(token: Token, text: string);
}
export declare class ChecklistNode extends ListRelatedNode {
    constructor(token: Token, text: string);
}
export declare class ChecklistCheckedNode extends ListRelatedNode {
    constructor(token: Token, text: string);
}
export declare class BlockquoteNode extends MarkdownNode {
    text: string;
    constructor(token: Token, text: string);
}
export declare class TextNode extends MarkdownNode {
    constructor(token: Token, text: string);
}
export declare class HorizontalRuleNode extends MarkdownNode {
    constructor(token: Token);
}
export declare class ImageNode extends MarkdownNode {
    alt: string;
    url: string;
    title?: string | undefined;
    constructor(token: Token, alt: string, url: string, title?: string | undefined);
}
export declare class LinkNode extends MarkdownNode {
    text: string;
    url: string;
    title?: string | undefined;
    constructor(token: Token, text: string, url: string, title?: string | undefined);
}
export declare class DisplayMathNode extends MarkdownNode {
    constructor(token: Token);
}
export declare class MathNode extends MarkdownNode {
    text: string;
    constructor(token: Token, text: string);
}
export declare class SuperscriptNode extends MarkdownNode {
    text: string;
    constructor(token: Token, text: string);
}
export declare class SubscriptNode extends MarkdownNode {
    text: string;
    constructor(token: Token, text: string);
}
export declare class ParenthesisNode extends MarkdownNode {
    text: string;
    constructor(token: Token, text: string);
}
export declare abstract class TextFormattingNode extends MarkdownNode {
    type: TokenType.BOLD | TokenType.ITALIC | TokenType.STRIKETHROUGH;
    value: string;
    text: string;
    constructor(type: TokenType.BOLD | TokenType.ITALIC | TokenType.STRIKETHROUGH, value: string, text: string);
}
export declare abstract class WhitespaceNode extends MarkdownNode {
    type: TokenType.SPACE | TokenType.TAB | TokenType.NEWLINE;
    value: string;
    text: string;
    constructor(type: TokenType.SPACE | TokenType.TAB | TokenType.NEWLINE, value: string, text: string);
}
export declare class TabNode extends WhitespaceNode {
    constructor(token: Token);
}
export declare class BlankNode extends ParagraphNode {
    constructor(token: Token);
}
export declare class SpaceNode extends WhitespaceNode {
    constructor(token: Token);
}
export declare class NewlineNode extends WhitespaceNode {
    kind: 'soft' | 'hard';
    constructor(token: Token, kind?: 'soft' | 'hard');
}
export declare class BoldNode extends TextFormattingNode {
    constructor(token: Token, text: string);
}
export declare class ItalicNode extends TextFormattingNode {
    constructor(token: Token, text: string);
}
export declare class StrikethroughNode extends TextFormattingNode {
    constructor(token: Token, text: string);
}
export declare abstract class CodeRelatedNode extends MarkdownNode {
    type: TokenType.INLINE_CODE | TokenType.CODE_BLOCK;
    value: string;
    code: string;
    constructor(type: TokenType.INLINE_CODE | TokenType.CODE_BLOCK, value: string, code: string);
}
export declare class InlineCodeNode extends CodeRelatedNode {
    constructor(token: Token, code: string);
}
export declare class CodeBlockNode extends CodeRelatedNode {
    language?: string | undefined;
    constructor(token: Token, code: string, language?: string | undefined);
}
export declare class IllegalNode extends MarkdownNode {
    constructor(token: Token);
}
export declare class EOFNode extends MarkdownNode {
    constructor(token: Token);
}
export declare class FootnoteReferenceNode extends MarkdownNode {
    number: number;
    occurrence: number;
    constructor(label: string, number: number, occurrence: number);
}
export declare class FootnoteNode extends MarkdownNode {
    number: number;
    references: number;
    constructor(label: string, number: number);
}
export interface FrontMatter {
    /** Original content between delimiter lines, including its final line ending. */
    raw: string;
    /** Entire block including delimiters and the closing line ending, if present. */
    range: SourceRange;
}
export declare class DocumentNode extends MarkdownNode {
    frontMatter?: FrontMatter;
    footnotes: FootnoteNode[];
    children: MarkdownNode[];
    constructor(children?: MarkdownNode[]);
}
