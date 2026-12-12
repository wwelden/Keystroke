// Define all possible token types
export var TokenType;
(function (TokenType) {
    // Headers
    TokenType["HEADER1"] = "HEADER1";
    TokenType["HEADER2"] = "HEADER2";
    TokenType["HEADER3"] = "HEADER3";
    TokenType["HEADER4"] = "HEADER4";
    TokenType["HEADER5"] = "HEADER5";
    TokenType["HEADER6"] = "HEADER6";
    TokenType["FRONT_MATTER"] = "FRONT_MATTER";
    TokenType["FOOTNOTE"] = "FOOTNOTE";
    TokenType["FOOTNOTE_REFERENCE"] = "FOOTNOTE_REFERENCE";
    TokenType["TABLE"] = "TABLE";
    TokenType["TABLE_ROW"] = "TABLE_ROW";
    TokenType["TABLE_CELL"] = "TABLE_CELL";
    // Lists
    TokenType["UNORDERED_LIST"] = "UNORDERED_LIST";
    TokenType["ORDERED_LIST"] = "ORDERED_LIST";
    TokenType["LIST_ITEM"] = "LIST_ITEM";
    TokenType["CHECKLIST"] = "CHECKLIST";
    TokenType["CHECKLIST_CHECKED"] = "CHECKLIST_CHECKED";
    // Text formatting
    TokenType["BOLD"] = "BOLD";
    TokenType["ITALIC"] = "ITALIC";
    TokenType["STRIKETHROUGH"] = "STRIKETHROUGH";
    TokenType["UNDERLINE"] = "UNDERLINE";
    TokenType["SUPERSCRIPT"] = "SUPERSCRIPT";
    TokenType["SUBSCRIPT"] = "SUBSCRIPT";
    // HIGHLIGHT = 'HIGHLIGHT',
    // COLOR = 'COLOR',
    TokenType["MATH"] = "MATH";
    TokenType["DISPLAY_MATH"] = "DISPLAY_MATH";
    // Code
    TokenType["INLINE_CODE"] = "INLINE_CODE";
    TokenType["CODE_BLOCK"] = "CODE_BLOCK";
    // Links and images
    TokenType["IMAGE"] = "IMAGE";
    TokenType["LINK"] = "LINK";
    TokenType["LINK_TEXT_START"] = "LINK_TEXT_START";
    TokenType["LINK_TEXT_END"] = "LINK_TEXT_END";
    TokenType["LINK_URL_START"] = "LINK_URL_START";
    TokenType["LINK_URL_END"] = "LINK_URL_END";
    // IMAGE = 'IMAGE',
    // Other
    TokenType["BLOCKQUOTE"] = "BLOCKQUOTE";
    TokenType["HORIZONTAL_RULE"] = "HORIZONTAL_RULE";
    TokenType["TEXT"] = "TEXT";
    TokenType["EOF"] = "EOF";
    TokenType["ILLEGAL"] = "ILLEGAL";
    TokenType["DOCUMENT"] = "DOCUMENT";
    TokenType["PARAGRAPH"] = "PARAGRAPH";
    //whitespace
    TokenType["SPACE"] = "SPACE";
    TokenType["TAB"] = "TAB";
    TokenType["NEWLINE"] = "NEWLINE";
    // Parentheses
    TokenType["LEFT_PARENTHESIS"] = "LEFT_PARENTHESIS";
    TokenType["RIGHT_PARENTHESIS"] = "RIGHT_PARENTHESIS";
    TokenType["LEFT_BRACKET"] = "LEFT_BRACKET";
    TokenType["RIGHT_BRACKET"] = "RIGHT_BRACKET";
    TokenType["LEFT_BRACE"] = "LEFT_BRACE";
    TokenType["RIGHT_BRACE"] = "RIGHT_BRACE";
})(TokenType || (TokenType = {}));
export class Token {
    constructor(type, literal, 
    // CODE_BLOCK only: the fence's language (first word of its info string).
    language) {
        this.type = type;
        this.literal = literal;
        this.language = language;
    }
}
