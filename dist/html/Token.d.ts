export declare enum TokenType {
    H1 = "H1",
    H2 = "H2",
    H3 = "H3",
    H4 = "H4",
    H5 = "H5",
    H6 = "H6",
    P = "P",
    DIV = "DIV",
    SPAN = "SPAN",
    B = "B",
    STRONG = "STRONG",
    I = "I",
    EM = "EM",
    U = "U",
    S = "S",
    SUP = "SUP",
    SUB = "SUB",
    UL = "UL",
    OL = "OL",
    LI = "LI",
    A = "A",
    IMG = "IMG",
    CODE = "CODE",
    PRE = "PRE",
    TABLE = "TABLE",
    TR = "TR",
    TD = "TD",
    TH = "TH",
    THEAD = "THEAD",
    TBODY = "TBODY",
    BLOCKQUOTE = "BLOCKQUOTE",
    HR = "HR",
    BR = "BR",
    TEXT = "TEXT",
    CONTENT = "CONTENT",
    TAG_OPEN = "TAG_OPEN",
    TAG_CLOSE = "TAG_CLOSE",
    TAG_SELF_CLOSE = "TAG_SELF_CLOSE",
    ATTRIBUTE = "ATTRIBUTE",
    ATTR_NAME = "ATTR_NAME",
    ATTR_VALUE = "ATTR_VALUE",
    SPACE = "SPACE",
    TAB = "TAB",
    NEWLINE = "NEWLINE",
    EOF = "EOF",
    ILLEGAL = "ILLEGAL",
    DOCUMENT = "DOCUMENT",
    LT = "LT",// <
    GT = "GT",// >
    SLASH = "SLASH",// /
    EQUALS = "EQUALS",// =
    QUOTE = "QUOTE",// "
    SINGLE_QUOTE = "SINGLE_QUOTE"
}
export type Attributes = {
    [name: string]: string;
};
export declare class Token {
    type: TokenType;
    literal: string;
    attributes: Attributes;
    constructor(type: TokenType, literal: string, attributes?: Attributes);
}
export declare function newToken(type: TokenType, literal: string): Token;
export declare function newTokenWithAttributes(type: TokenType, literal: string, attributes: Attributes): Token;
