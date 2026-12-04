import { Token, TokenType } from "./Token.js";
export declare function decodeHTMLEntities(value: string): string;
export declare function isLetter(ch: string): boolean;
export declare function isDigit(ch: string): boolean;
export declare function isAlphaNumeric(ch: string): boolean;
export declare class Lexer {
    private input;
    private position;
    private readPosition;
    private ch;
    private unclosedRawText;
    constructor(input: string);
    private readChar;
    private peekChar;
    nextToken(): Token;
    private skipRawText;
    private atTagStart;
    private readOpeningTag;
    private readClosingTag;
    private tagTokenType;
    private readTagName;
    getTokenTypeFromTag(tagName: string): TokenType;
    private skipWhitespace;
    private readTextRun;
    readTextContent(): string;
    private readHTMLEntity;
    decodeHTMLEntity(entity: string): string;
}
