import { Lexer } from './Lexer.js';
import { DocumentNode } from './Ast.js';
export declare class Parser {
    private lexer;
    private curToken;
    private peekToken;
    private errors;
    private braceLeadingSpace;
    private braceTrailingSpace;
    private failedScanStart;
    private failedScanEnd;
    private failedScanAtBlankLine;
    private lists;
    constructor(lexer: Lexer);
    private nextToken;
    getErrors(): string[];
    private peekError;
    parseDocument(): DocumentNode;
    /**
     * Appends `node` (if any) to `children`, inserting a single space when
     * whitespace separated it from the previous inline sibling. A blank line
     * (two newlines in a row) between paragraph content instead records a
     * paragraph break in `flow.breaks` for groupParagraphs.
     */
    private appendElement;
    /**
     * True when parsing an element advanced onto an \item or \end that it
     * left for the enclosing loop to handle; that loop must not skip past it.
     */
    private stoppedOnTerminator;
    private parseElement;
    /**
     * Reads \setcounter{enumi}{4} (enumi to enumiv, a whole number) and returns
     * true; anything else is left unread. It prints nothing: the next \item of
     * the open enumerate at that level is numbered one more. With no enumerate
     * open at that level it has no effect, as the counter is reset when one begins.
     */
    private parseEnumerateCounter;
    private parseSection;
    private parseCommand;
    private parseEnvironment;
    /**
     * Reads the environment body verbatim up to \end{name}, keeping spaces and
     * line breaks. The line break after \begin{name}[...] and the one before
     * \end{name} are not part of the content.
     */
    private parseVerbatimContent;
    private parseTableContent;
    private parseItem;
    private parseHref;
    private parseLineBreak;
    private parseHrule;
    private parseMath;
    private parseText;
    private parseComment;
    private getEnvironmentType;
    /**
     * Parses a brace group into child nodes: nested formatting commands become
     * CommandNodes and everything else is kept as literal text. Whitespace
     * between tokens is kept as a single space. curToken must be LBRACE; the
     * closing brace is left as curToken for the caller. Also returns the
     * group's source text (whitespace collapsed) for CommandNode.value.
     * With `mathIsLiteral`, commands between $ or $$ delimiters stay literal
     * too, here and in nested commands, so the math source reaches the page
     * in one piece.
     */
    private parseBraceChildren;
    /**
     * True when peekToken opens an optional argument whose closing ']' is
     * followed by a mandatory '{', as parseCommand expects. Rewinds the lexer.
     * With `withinParagraph`, the ']' must come before the next blank line.
     */
    private peekIsOptionalBeforeBrace;
    private readBraceContent;
    private readBracketContent;
    private skipToEndOfCommand;
    private curTokenIs;
    private peekTokenIs;
    private expectPeek;
}
