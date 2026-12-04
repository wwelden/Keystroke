import { Token } from "./Token.js";
export declare class Lexer {
    private input;
    private position;
    private readPosition;
    private ch;
    private atLineStart;
    constructor(input: string);
    /** Opaque read position, so a parser can look ahead and rewind with restoreState. */
    saveState(): [number, number, string, boolean];
    restoreState([position, readPosition, ch, atLineStart]: [number, number, string, boolean]): void;
    private readChar;
    private peekChar;
    private isDigit;
    private isBlankOrEnd;
    private readText;
    nextToken(): Token;
    private readRun;
    private readIntrawordUnderscores;
    private isMarkerAsText;
    private readFencedCode;
    private readToken;
}
