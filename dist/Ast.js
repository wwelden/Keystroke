import { TokenType } from "./Token.js";
export class MarkdownNode {
    constructor(type, value) {
        this.type = type;
        this.value = value;
        this.children = [];
    }
}
export class HeaderNode extends MarkdownNode {
    constructor(type, value, level, text = '', children = []) {
        super(type, value);
        this.type = type;
        this.value = value;
        this.level = level;
        this.text = text;
        this.children = children;
    }
}
export class Header1Node extends HeaderNode {
    constructor(token) {
        super(TokenType.HEADER1, token.literal, 1);
    }
}
export class Header2Node extends HeaderNode {
    constructor(token) {
        super(TokenType.HEADER2, token.literal, 2);
    }
}
export class Header3Node extends HeaderNode {
    constructor(token) {
        super(TokenType.HEADER3, token.literal, 3);
    }
}
export class Header4Node extends HeaderNode {
    constructor(token) {
        super(TokenType.HEADER4, token.literal, 4);
    }
}
export class Header5Node extends HeaderNode {
    constructor(token) {
        super(TokenType.HEADER5, token.literal, 5);
    }
}
export class Header6Node extends HeaderNode {
    constructor(token) {
        super(TokenType.HEADER6, token.literal, 6);
    }
}
export class ParagraphNode extends MarkdownNode {
    constructor(token, text) {
        super(TokenType.PARAGRAPH, token.literal);
        this.text = text;
    }
}
export class TableNode extends MarkdownNode {
    constructor() { super(TokenType.TABLE, ''); }
}
export class TableRowNode extends MarkdownNode {
    constructor(header) {
        super(TokenType.TABLE_ROW, '');
        this.header = header;
    }
}
export class TableCellNode extends MarkdownNode {
    constructor(header, alignment) {
        super(TokenType.TABLE_CELL, '');
        this.header = header;
        this.alignment = alignment;
    }
}
export class ListNode extends MarkdownNode {
    constructor(token, ordered, items = []) {
        super(token.type, token.literal);
        this.ordered = ordered;
        this.items = items;
        this.children = items;
    }
}
export class ListRelatedNode extends MarkdownNode {
    constructor(type, value, text) {
        super(type, value);
        this.type = type;
        this.value = value;
        this.text = text;
    }
}
export class ListItemNode extends ListRelatedNode {
    constructor(token, text) {
        super(TokenType.LIST_ITEM, token.literal, text);
        this.children.push(new TextNode(token, text));
    }
}
export class ChecklistNode extends ListRelatedNode {
    constructor(token, text) {
        super(TokenType.CHECKLIST, token.literal, text);
        this.children.push(new TextNode(token, text));
    }
}
export class ChecklistCheckedNode extends ListRelatedNode {
    constructor(token, text) {
        super(TokenType.CHECKLIST_CHECKED, token.literal, text);
        this.children.push(new TextNode(token, text));
    }
}
export class BlockquoteNode extends MarkdownNode {
    constructor(token, text) {
        super(TokenType.BLOCKQUOTE, token.literal);
        this.text = text;
        this.children = [new TextNode(token, text)];
    }
}
export class TextNode extends MarkdownNode {
    constructor(token, text) {
        super(TokenType.TEXT, token.literal);
        this.value = text;
    }
}
export class HorizontalRuleNode extends MarkdownNode {
    constructor(token) {
        super(TokenType.HORIZONTAL_RULE, token.literal);
    }
}
export class ImageNode extends MarkdownNode {
    constructor(token, alt, url, title) {
        super(TokenType.IMAGE, token.literal);
        this.alt = alt;
        this.url = url;
        this.title = title;
    }
}
export class LinkNode extends MarkdownNode {
    constructor(token, text, url, title) {
        super(TokenType.LINK, token.literal);
        this.text = text;
        this.url = url;
        this.title = title;
    }
}
export class DisplayMathNode extends MarkdownNode {
    constructor(token) {
        super(TokenType.DISPLAY_MATH, token.literal);
    }
}
export class MathNode extends MarkdownNode {
    constructor(token, text) {
        super(TokenType.MATH, token.literal);
        this.text = text;
        // this.children.push(new TextNode(token, text));
    }
}
export class SuperscriptNode extends MarkdownNode {
    constructor(token, text) {
        super(TokenType.SUPERSCRIPT, token.literal);
        this.text = text;
    }
}
export class SubscriptNode extends MarkdownNode {
    constructor(token, text) {
        super(TokenType.SUBSCRIPT, token.literal);
        this.text = text;
    }
}
export class ParenthesisNode extends MarkdownNode {
    constructor(token, text) {
        super(TokenType.LEFT_PARENTHESIS, token.literal);
        this.text = text;
        this.children.push(new TextNode(token, text));
    }
}
export class TextFormattingNode extends MarkdownNode {
    constructor(type, value, text) {
        super(type, value);
        this.type = type;
        this.value = value;
        this.text = text;
    }
}
export class WhitespaceNode extends MarkdownNode {
    constructor(type, value, text) {
        super(type, value);
        this.type = type;
        this.value = value;
        this.text = text;
    }
}
export class TabNode extends WhitespaceNode {
    constructor(token) {
        super(TokenType.TAB, token.literal, '');
    }
}
export class BlankNode extends ParagraphNode {
    constructor(token) {
        super(token, '');
    }
}
export class SpaceNode extends WhitespaceNode {
    constructor(token) {
        super(TokenType.SPACE, token.literal, '');
    }
}
export class NewlineNode extends WhitespaceNode {
    constructor(token, kind = 'hard') {
        super(TokenType.NEWLINE, token.literal, '');
        this.kind = kind;
    }
}
export class BoldNode extends TextFormattingNode {
    constructor(token, text) {
        super(TokenType.BOLD, token.literal, text);
    }
}
export class ItalicNode extends TextFormattingNode {
    constructor(token, text) {
        super(TokenType.ITALIC, token.literal, text);
    }
}
export class StrikethroughNode extends TextFormattingNode {
    constructor(token, text) {
        super(TokenType.STRIKETHROUGH, token.literal, text);
    }
}
export class CodeRelatedNode extends MarkdownNode {
    constructor(type, value, code) {
        super(type, value);
        this.type = type;
        this.value = value;
        this.code = code;
    }
}
export class InlineCodeNode extends CodeRelatedNode {
    constructor(token, code) {
        super(TokenType.INLINE_CODE, token.literal, code);
    }
}
export class CodeBlockNode extends CodeRelatedNode {
    constructor(token, code, language) {
        super(TokenType.CODE_BLOCK, token.literal, code);
        this.language = language;
    }
}
export class IllegalNode extends MarkdownNode {
    constructor(token) {
        super(TokenType.ILLEGAL, token.literal);
    }
}
export class EOFNode extends MarkdownNode {
    constructor(token) {
        super(TokenType.EOF, token.literal);
    }
}
export class FootnoteReferenceNode extends MarkdownNode {
    constructor(label, number, occurrence) {
        super(TokenType.FOOTNOTE_REFERENCE, label);
        this.number = number;
        this.occurrence = occurrence;
    }
}
export class FootnoteNode extends MarkdownNode {
    constructor(label, number) {
        super(TokenType.FOOTNOTE, label);
        this.number = number;
        this.references = 0;
    }
}
export class DocumentNode extends MarkdownNode {
    constructor(children = []) {
        super(TokenType.DOCUMENT, "document");
        this.footnotes = [];
        this.children = children;
    }
}
