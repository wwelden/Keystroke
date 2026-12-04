import { Attributes, TokenType } from "./Token.js";
export interface Node {
    tokenLiteral(): string;
    toString(): string;
    renderLaTeX(): string;
}
export type NodeType = TokenType | '';
export interface HTMLNodeInit {
    type?: NodeType;
    tagName?: string;
    content?: string;
    attributes?: Attributes;
    children?: Node[];
}
export declare class HTMLNode implements Node {
    type: NodeType;
    tagName: string;
    content: string;
    attributes: Attributes;
    children: Node[];
    constructor(init?: HTMLNodeInit);
    tokenLiteral(): string;
    toString(): string;
    renderLaTeX(): string;
    protected renderChildrenLaTeX(): string;
}
export declare class DocumentNode extends HTMLNode {
    constructor(children?: Node[]);
    renderLaTeX(): string;
}
export declare class HeaderNode extends HTMLNode {
    level: number;
    constructor(level: number, content?: string, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class ParagraphNode extends HTMLNode {
    constructor(content?: string, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class TextNode extends HTMLNode {
    text: string;
    constructor(text: string);
    renderLaTeX(): string;
}
export declare class FormattingNode extends HTMLNode {
    formatType: string;
    constructor(formatType: string, content?: string, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class ListNode extends HTMLNode {
    ordered: boolean;
    items: ListItemNode[];
    constructor(ordered: boolean, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class ListItemNode extends HTMLNode {
    implied: boolean;
    constructor(content?: string, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class LinkNode extends HTMLNode {
    url: string;
    text: string;
    constructor(url: string, text?: string, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class CodeNode extends HTMLNode {
    language: string;
    constructor(content?: string, language?: string, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class PreNode extends HTMLNode {
    language: string;
    constructor(content?: string, language?: string, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class BlockquoteNode extends HTMLNode {
    constructor(content?: string, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class TableNode extends HTMLNode {
    rows: TableRowNode[];
    constructor(attributes?: Attributes);
    renderLaTeX(): string;
    private strayContent;
}
export declare class TableRowNode extends HTMLNode {
    cells: TableCellNode[];
    constructor(attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class TableCellNode extends HTMLNode {
    isHeader: boolean;
    constructor(content?: string, isHeader?: boolean, attributes?: Attributes);
    renderLaTeX(): string;
}
export declare class BreakNode extends HTMLNode {
    constructor();
    renderLaTeX(): string;
}
export declare class HorizontalRuleNode extends HTMLNode {
    constructor(attributes?: Attributes);
    renderLaTeX(): string;
}
