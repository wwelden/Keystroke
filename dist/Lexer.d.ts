import { SourcePosition, Token } from "./Token.js";
export declare class Lexer {
    private readonly origin;
    private input;
    private position;
    private readPosition;
    private ch;
    private atLineStart;
    private readonly lines;
    private lineIndex;
    constructor(input: string, origin?: SourcePosition);
    /** Opaque read position, so a parser can look ahead and rewind with restoreState. */
    saveState(): [number, number, string, boolean];
    restoreState([position, readPosition, ch, atLineStart]: [number, number, string, boolean]): void;
    private readChar;
    private peekChar;
    private isDigit;
    private isBlankOrEnd;
    private readText;
    private sourcePosition;
    nextToken(): Token;
    private readRun;
    private readIntrawordUnderscores;
    private isMarkerAsText;
    private readFencedCode;
    private readToken;
}
