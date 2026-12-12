import { SourcePosition, Token } from "./Token.js";
export interface ParseOptions {
    /** Group top-level prose into paragraphs. Set false for the v1 flat AST. */
    paragraphs?: boolean;
    /** Recognize a leading pair of standalone --- lines as a metadata block. */
    frontMatter?: boolean;
}
export declare class Lexer {
    private readonly origin;
    private metadata?;
    private input;
    private position;
    private readPosition;
    private ch;
    private atLineStart;
    private readonly lines;
    private lineIndex;
    constructor(input: string, origin?: SourcePosition, options?: ParseOptions);
    definitionCandidates(): Generator<{
        line: number;
        text: string;
    }>;
    lineStart(line: number): SourcePosition;
    /** Read a normalized source line without advancing token lookahead. */
    lineText(line: number): string;
    /** Map original columns to indices in a possibly embedded line (e.g. a table cell). */
    lineIndexOf(position: SourcePosition): number;
    static inline(input: string, origin: SourcePosition): Lexer;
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
    private readDisplayMath;
    private readToken;
}
