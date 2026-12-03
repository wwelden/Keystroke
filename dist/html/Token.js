// Token types for the HTML -> LaTeX lexer
export var TokenType;
(function (TokenType) {
    // HTML Tags
    TokenType["H1"] = "H1";
    TokenType["H2"] = "H2";
    TokenType["H3"] = "H3";
    TokenType["H4"] = "H4";
    TokenType["H5"] = "H5";
    TokenType["H6"] = "H6";
    TokenType["P"] = "P";
    TokenType["DIV"] = "DIV";
    TokenType["SPAN"] = "SPAN";
    // Text formatting
    TokenType["B"] = "B";
    TokenType["STRONG"] = "STRONG";
    TokenType["I"] = "I";
    TokenType["EM"] = "EM";
    TokenType["U"] = "U";
    TokenType["S"] = "S";
    TokenType["SUP"] = "SUP";
    TokenType["SUB"] = "SUB";
    // Lists
    TokenType["UL"] = "UL";
    TokenType["OL"] = "OL";
    TokenType["LI"] = "LI";
    // Links and images
    TokenType["A"] = "A";
    TokenType["IMG"] = "IMG";
    // Code
    TokenType["CODE"] = "CODE";
    TokenType["PRE"] = "PRE";
    // Tables
    TokenType["TABLE"] = "TABLE";
    TokenType["TR"] = "TR";
    TokenType["TD"] = "TD";
    TokenType["TH"] = "TH";
    TokenType["THEAD"] = "THEAD";
    TokenType["TBODY"] = "TBODY";
    // Block elements
    TokenType["BLOCKQUOTE"] = "BLOCKQUOTE";
    TokenType["HR"] = "HR";
    TokenType["BR"] = "BR";
    // Special characters and content
    TokenType["TEXT"] = "TEXT";
    TokenType["CONTENT"] = "CONTENT";
    // Structural
    TokenType["TAG_OPEN"] = "TAG_OPEN";
    TokenType["TAG_CLOSE"] = "TAG_CLOSE";
    TokenType["TAG_SELF_CLOSE"] = "TAG_SELF_CLOSE";
    TokenType["ATTRIBUTE"] = "ATTRIBUTE";
    TokenType["ATTR_NAME"] = "ATTR_NAME";
    TokenType["ATTR_VALUE"] = "ATTR_VALUE";
    // Whitespace
    TokenType["SPACE"] = "SPACE";
    TokenType["TAB"] = "TAB";
    TokenType["NEWLINE"] = "NEWLINE";
    // Special tokens
    TokenType["EOF"] = "EOF";
    TokenType["ILLEGAL"] = "ILLEGAL";
    TokenType["DOCUMENT"] = "DOCUMENT";
    // Symbols
    TokenType["LT"] = "LT";
    TokenType["GT"] = "GT";
    TokenType["SLASH"] = "SLASH";
    TokenType["EQUALS"] = "EQUALS";
    TokenType["QUOTE"] = "QUOTE";
    TokenType["SINGLE_QUOTE"] = "SINGLE_QUOTE";
})(TokenType || (TokenType = {}));
export class Token {
    constructor(type, literal, attributes = {}) {
        this.type = type;
        this.literal = literal;
        this.attributes = attributes;
    }
}
export function newToken(type, literal) {
    return new Token(type, literal, {});
}
export function newTokenWithAttributes(type, literal, attributes) {
    return new Token(type, literal, attributes);
}
