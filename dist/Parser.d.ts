import { Lexer } from "./Lexer.js";
import { Token } from "./Token.js";
import { DocumentNode } from "./Ast.js";
export declare class Parser {
    private lexer;
    private currentToken;
    private peekToken;
    private peekNextToken;
    private errors;
    private noClosingParenthesis;
    constructor(lexer: Lexer, currentToken?: Token, peekToken?: Token, peekNextToken?: Token);
    getErrors(): string[];
    private nextToken;
    private currentTokenIs;
    private isSpaceOrTab;
    private addError;
    private parseHeader;
    private isUnorderedMarker;
    private parseList;
    private parseListItem;
    private parseLineInline;
    private parseText;
    /**
     * Parses one inline construct inside a container (heading, blockquote,
     * emphasis). Leaves currentToken on the first token it did
     * not consume. Tokens with no inline meaning (`]`, `{`, `}`) are kept as
     * their literal text, as in parseLineInline. Callers stop on their own
     * closing delimiter before calling this.
     */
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
    private parseBold;
    private parseItalic;
    private parseStrikethrough;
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
    parse(): DocumentNode;
}
