import { Lexer, type ParseOptions } from "./Lexer.js";
import { SourceRange, Token } from "./Token.js";
import { DocumentNode } from "./Ast.js";
export interface Diagnostic {
    severity: 'warning';
    message: string;
    range: SourceRange;
}
export declare class Parser {
    private lexer;
    private currentToken;
    private peekToken;
    private peekNextToken;
    private references;
    private errors;
    private diagnostics;
    private noClosingParenthesis;
    constructor(lexer: Lexer, currentToken?: Token, peekToken?: Token, peekNextToken?: Token);
    getErrors(): string[];
    /** Warnings in source order. Manually supplied tokens without ranges are omitted. */
    getDiagnostics(): Diagnostic[];
    private nextToken;
    private currentTokenIs;
    private isSpaceOrTab;
    private addError;
    private parseHeader;
    private isUnorderedMarker;
    private appendListItem;
    private parseListItem;
    private parseLineInline;
    private prose;
    private parseText;
    private parseAutolink;
    private parseInlineNode;
    /**
     * True when the $ at currentToken has a closing $ before the container's
     * `closer`, the end of the line or EOF. Rewinds the lexer.
     */
    private hasClosingMath;
    private hasClosing;
    private hasClosingParenthesis;
    private parseBlockquote;
    private parseHorizontalRule;
    private parseLink;
    private makeLink;
    private parseMath;
    private parseSuperscript;
    private parseSubscript;
    /**
     * Reads the operand after a ^ or ~ (`marker`) and returns its text. Leaves
     * currentToken on the first token after the script. The operand is one of:
     * - a parenthesized group: `x^(a+b)`
     * - an optional sign, then a number or a run of letters and digits:
     *   `x^2`, `x^-2`, `x^2.5`, `y~ij`
     * The operand ends where that pattern does, so `x^2+y` is
     * `x<sup>2</sup>+y` and `x^2+y^2` has two scripts; the rest of the text
     * token stays for the caller. A marker right after the operand closes the
     * paired form: `x^2^`, `H~2~O`. A group runs to its `)`, even past the
     * enclosing container's `closer`: `*e^(i*pi)*`. An unclosed group ends at
     * the `closer` or the line's end, so `**x^(a** y` closes its bold.
     */
    private parseScriptOperand;
    private readUnbracketedOperand;
    private takeOperandPrefix;
    private parseCode;
    private parseCodeBlock;
    private consumeLine;
    private parseFragment;
    private parseFootnotes;
    private tableRow;
    private parseTable;
    private parseProseLine;
    parse(options?: Pick<ParseOptions, 'paragraphs'>): DocumentNode;
}
