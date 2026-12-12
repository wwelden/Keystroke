import { SourceRange, Token, TokenType } from "./Token.js";

export abstract class MarkdownNode {
	range?: SourceRange;
	constructor(public type: TokenType, public value: string) { }
	children: MarkdownNode[] = [];
}

export abstract class HeaderNode extends MarkdownNode {
	constructor(
		public type: TokenType.HEADER1 | TokenType.HEADER2 | TokenType.HEADER3 | TokenType.HEADER4 | TokenType.HEADER5 | TokenType.HEADER6,
		public value: string,
		public level: number,
		public text: string = '',
		children: MarkdownNode[] = []
	) {
		super(type, value);
		this.children = children;
	}
}

export class Header1Node extends HeaderNode {
	constructor(token: Token) {
		super(TokenType.HEADER1, token.literal, 1);
	}
}

export class Header2Node extends HeaderNode {
	constructor(token: Token) {
		super(TokenType.HEADER2, token.literal, 2);
	}
}

export class Header3Node extends HeaderNode {
	constructor(token: Token) {
		super(TokenType.HEADER3, token.literal, 3);
	}
}

export class Header4Node extends HeaderNode {
	constructor(token: Token) {
		super(TokenType.HEADER4, token.literal, 4);
	}
}

export class Header5Node extends HeaderNode {
	constructor(token: Token) {
		super(TokenType.HEADER5, token.literal, 5);
	}
}

export class Header6Node extends HeaderNode {
	constructor(token: Token) {
		super(TokenType.HEADER6, token.literal, 6);
	}
}

export class ParagraphNode extends MarkdownNode {
	constructor(token: Token, public text: string) {
		super(TokenType.PARAGRAPH, token.literal);
	}
}

export type TableAlignment = 'left' | 'right' | 'center' | null;

export class TableNode extends MarkdownNode {
	constructor() { super(TokenType.TABLE, ''); }
}

export class TableRowNode extends MarkdownNode {
	constructor(public header: boolean) { super(TokenType.TABLE_ROW, ''); }
}

export class TableCellNode extends MarkdownNode {
	constructor(public header: boolean, public alignment: TableAlignment) {
		super(TokenType.TABLE_CELL, '');
	}
}

export class ListNode extends MarkdownNode {
	constructor(
		token: Token,
		public ordered: boolean,
		public items: ListRelatedNode[] = []
	) {
		super(token.type as TokenType.UNORDERED_LIST | TokenType.ORDERED_LIST, token.literal);
		this.children = items;
	}
}

export abstract class ListRelatedNode extends MarkdownNode {
	constructor(
		public type: TokenType.LIST_ITEM | TokenType.CHECKLIST | TokenType.CHECKLIST_CHECKED,
		public value: string,
		public text: string
	) {
		super(type, value);
	}
}

export class ListItemNode extends ListRelatedNode {
	constructor(token: Token, text: string) {
		super(TokenType.LIST_ITEM, token.literal, text);
		this.children.push(new TextNode(token, text));
	}
}

export class ChecklistNode extends ListRelatedNode {
	constructor(token: Token, text: string) {
		super(TokenType.CHECKLIST, token.literal, text);
		this.children.push(new TextNode(token, text));
	}
}

export class ChecklistCheckedNode extends ListRelatedNode {
	constructor(token: Token, text: string) {
		super(TokenType.CHECKLIST_CHECKED, token.literal, text);
		this.children.push(new TextNode(token, text));
	}
}

export class BlockquoteNode extends MarkdownNode {
	constructor(token: Token, public text: string) {
		super(TokenType.BLOCKQUOTE, token.literal);
		this.children = [new TextNode(token, text)];
	}
}

export class TextNode extends MarkdownNode {
	constructor(token: Token, text: string) {
		super(TokenType.TEXT, token.literal);
		this.value = text;
	}
}

export class HorizontalRuleNode extends MarkdownNode {
	constructor(token: Token) {
		super(TokenType.HORIZONTAL_RULE, token.literal);
	}
}

export class ImageNode extends MarkdownNode {
	constructor(token: Token, public alt: string, public url: string, public title?: string) {
		super(TokenType.IMAGE, token.literal);
	}
}

export class LinkNode extends MarkdownNode {
	constructor(
		token: Token,
		public text: string,
		public url: string,
		public title?: string
	) {
		super(TokenType.LINK, token.literal);
	}
}

export class DisplayMathNode extends MarkdownNode {
	constructor(token: Token) {
		super(TokenType.DISPLAY_MATH, token.literal);
	}
}

export class MathNode extends MarkdownNode {
	constructor(token: Token, public text: string) {
		super(TokenType.MATH, token.literal);
		// this.children.push(new TextNode(token, text));
	}
}

export class SuperscriptNode extends MarkdownNode {
	constructor(token: Token, public text: string) {
		super(TokenType.SUPERSCRIPT, token.literal);
	}
}

export class SubscriptNode extends MarkdownNode {
	constructor(token: Token, public text: string) {
		super(TokenType.SUBSCRIPT, token.literal);
	}
}

export class ParenthesisNode extends MarkdownNode {
	constructor(token: Token, public text: string) {
		super(TokenType.LEFT_PARENTHESIS, token.literal);
		this.children.push(new TextNode(token, text));
	}
}

export abstract class TextFormattingNode extends MarkdownNode {
	constructor(
		public type: TokenType.BOLD | TokenType.ITALIC | TokenType.STRIKETHROUGH,
		public value: string,
		public text: string
	) {
		super(type, value);
	}
}

export abstract class WhitespaceNode extends MarkdownNode {
	constructor(
		public type: TokenType.SPACE | TokenType.TAB | TokenType.NEWLINE,
		public value: string,
		public text: string
	) {
		super(type, value);
	}
}

export class TabNode extends WhitespaceNode {
	constructor(token: Token) {
		super(TokenType.TAB, token.literal, '');
	}
}
export class BlankNode extends ParagraphNode {
	constructor(token: Token) {
		super(token, '');
	}
}

export class SpaceNode extends WhitespaceNode {
	constructor(token: Token) {
		super(TokenType.SPACE, token.literal, '');
	}
}

export class NewlineNode extends WhitespaceNode {
	constructor(token: Token, public kind: 'soft' | 'hard' = 'hard') {
		super(TokenType.NEWLINE, token.literal, '');
	}
}

export class BoldNode extends TextFormattingNode {
	constructor(token: Token, text: string) {
		super(TokenType.BOLD, token.literal, text);
	}
}

export class ItalicNode extends TextFormattingNode {
	constructor(token: Token, text: string) {
		super(TokenType.ITALIC, token.literal, text);
	}
}

export class StrikethroughNode extends TextFormattingNode {
	constructor(token: Token, text: string) {
		super(TokenType.STRIKETHROUGH, token.literal, text);
	}
}

export abstract class CodeRelatedNode extends MarkdownNode {
	constructor(
		public type: TokenType.INLINE_CODE | TokenType.CODE_BLOCK,
		public value: string,
		public code: string
	) {
		super(type, value);
	}
}

export class InlineCodeNode extends CodeRelatedNode {
	constructor(token: Token, code: string) {
		super(TokenType.INLINE_CODE, token.literal, code);
	}
}

export class CodeBlockNode extends CodeRelatedNode {
	constructor(token: Token, code: string, public language?: string) {
		super(TokenType.CODE_BLOCK, token.literal, code);
	}
}

export class IllegalNode extends MarkdownNode {
	constructor(token: Token) {
		super(TokenType.ILLEGAL, token.literal);
	}
}

export class EOFNode extends MarkdownNode {
	constructor(token: Token) {
		super(TokenType.EOF, token.literal);
	}
}

export class FootnoteReferenceNode extends MarkdownNode {
	constructor(label: string, public number: number, public occurrence: number) {
		super(TokenType.FOOTNOTE_REFERENCE, label);
	}
}

export class FootnoteNode extends MarkdownNode {
	references = 0;
	constructor(label: string, public number: number) {
		super(TokenType.FOOTNOTE, label);
	}
}

export interface FrontMatter {
	/** Original content between delimiter lines, including its final line ending. */
	raw: string;
	/** Entire block including delimiters and the closing line ending, if present. */
	range: SourceRange;
}

export class DocumentNode extends MarkdownNode {
	frontMatter?: FrontMatter;
	footnotes: FootnoteNode[] = [];
	children: MarkdownNode[];

	constructor(children: MarkdownNode[] = []) {
		super(TokenType.DOCUMENT, "document");
		this.children = children;
	}
}
