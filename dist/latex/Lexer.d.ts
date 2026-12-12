import { Token } from './Token.js';
export declare class Lexer {
    readonly target: 'html' | 'markdown';
    private input;
    private position;
    private readPosition;
    private ch;
    constructor(input: string, target?: 'html' | 'markdown');
    /** Opaque read position, so a parser can look ahead and rewind with restoreState. */
    saveState(): [number, number, string];
    restoreState([position, readPosition, ch]: [number, number, string]): void;
    private readChar;
    private chIs;
    private peekChar;
    nextToken(): Token;
    private readToken;
    /**
     * Returns the current character as an ILLEGAL literal. Unlike Go (which
     * emits one token per byte and re-encodes each byte as a Latin-1 rune,
     * producing mojibake), a surrogate pair is kept together so the original
     * character survives. Leaves the lexer on the last code unit consumed.
     */
    private readIllegal;
    private readCommand;
    private getCommandType;
    private readIdentifier;
    private readText;
    private readComment;
    /** Skips spaces, tabs and carriage returns; returns true if any were skipped. */
    private skipWhitespace;
    /** True when `text` appears in the source at or after offset `start`. */
    containsFrom(start: number, text: string): boolean;
    /**
     * Returns the raw source from `start` up to (not including) `terminator`,
     * then resumes lexing just after the terminator, or at EOF if it never
     * appears. Used for verbatim environments such as verbatim and lstlisting.
     */
    readVerbatim(start: number, terminator: string): string;
    /** Reads content between braces { ... }. Not used by the parser (as in Go). */
    readBraceContent(): string;
    /** Reads content between brackets [ ... ]. Not used by the parser (as in Go). */
    readBracketContent(): string;
    /** Reads content up to the given math delimiter. Not used by the parser (as in Go). */
    readMathContent(delimiter: string): string;
}
export declare function isLetter(ch: string): boolean;
export declare function isDigit(ch: string): boolean;
export declare function isWhitespace(ch: string): boolean;
export declare function isText(ch: string): boolean;
