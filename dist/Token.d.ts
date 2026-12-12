export declare enum TokenType {
    HEADER1 = "HEADER1",
    HEADER2 = "HEADER2",
    HEADER3 = "HEADER3",
    HEADER4 = "HEADER4",
    HEADER5 = "HEADER5",
    HEADER6 = "HEADER6",
    FRONT_MATTER = "FRONT_MATTER",
    FOOTNOTE = "FOOTNOTE",
    FOOTNOTE_REFERENCE = "FOOTNOTE_REFERENCE",
    TABLE = "TABLE",
    TABLE_ROW = "TABLE_ROW",
    TABLE_CELL = "TABLE_CELL",
    UNORDERED_LIST = "UNORDERED_LIST",
    ORDERED_LIST = "ORDERED_LIST",
    LIST_ITEM = "LIST_ITEM",
    CHECKLIST = "CHECKLIST",
    CHECKLIST_CHECKED = "CHECKLIST_CHECKED",
    BOLD = "BOLD",
    ITALIC = "ITALIC",
    STRIKETHROUGH = "STRIKETHROUGH",
    UNDERLINE = "UNDERLINE",
    SUPERSCRIPT = "SUPERSCRIPT",
    SUBSCRIPT = "SUBSCRIPT",
    MATH = "MATH",
    DISPLAY_MATH = "DISPLAY_MATH",
    INLINE_CODE = "INLINE_CODE",
    CODE_BLOCK = "CODE_BLOCK",
    IMAGE = "IMAGE",
    LINK = "LINK",
    LINK_TEXT_START = "LINK_TEXT_START",
    LINK_TEXT_END = "LINK_TEXT_END",
    LINK_URL_START = "LINK_URL_START",
    LINK_URL_END = "LINK_URL_END",
    BLOCKQUOTE = "BLOCKQUOTE",
    HORIZONTAL_RULE = "HORIZONTAL_RULE",
    TEXT = "TEXT",// Regular text
    EOF = "EOF",// End of file
    ILLEGAL = "ILLEGAL",// Unknown token
    DOCUMENT = "DOCUMENT",// Root node
    PARAGRAPH = "PARAGRAPH",// Paragraph
    SPACE = "SPACE",
    TAB = "TAB",
    NEWLINE = "NEWLINE",
    LEFT_PARENTHESIS = "LEFT_PARENTHESIS",
    RIGHT_PARENTHESIS = "RIGHT_PARENTHESIS",
    LEFT_BRACKET = "LEFT_BRACKET",
    RIGHT_BRACKET = "RIGHT_BRACKET",
    LEFT_BRACE = "LEFT_BRACE",
    RIGHT_BRACE = "RIGHT_BRACE"
}
/** UTF-16 units in the original input. Offset starts at 0, line and column at 1. */
export interface SourcePosition {
    readonly offset: number;
    readonly line: number;
    readonly column: number;
}
/** Includes start and excludes end, as in String.slice. */
export interface SourceRange {
    readonly start: SourcePosition;
    readonly end: SourcePosition;
}
export declare class Token {
    type: TokenType;
    literal: string;
    language?: string | undefined;
    range?: SourceRange;
    constructor(type: TokenType, literal: string, language?: string | undefined);
}
