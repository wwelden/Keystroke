// Token definitions for the LaTeX -> HTML converter.
// Ported from the Go package keystroke/latek/tokens.
export var TokenType;
(function (TokenType) {
    // LaTeX sectioning commands
    TokenType["SECTION"] = "SECTION";
    TokenType["SUBSECTION"] = "SUBSECTION";
    TokenType["SUBSUBSECTION"] = "SUBSUBSECTION";
    TokenType["PARAGRAPH"] = "PARAGRAPH";
    TokenType["SUBPARAGRAPH"] = "SUBPARAGRAPH";
    // Text formatting commands
    TokenType["TEXTBF"] = "TEXTBF";
    TokenType["TEXTIT"] = "TEXTIT";
    TokenType["UNDERLINE"] = "UNDERLINE";
    TokenType["SOUT"] = "SOUT";
    TokenType["TEXTSUPERSCRIPT"] = "TEXTSUPERSCRIPT";
    TokenType["TEXTSUBSCRIPT"] = "TEXTSUBSCRIPT";
    TokenType["TEXTTT"] = "TEXTTT";
    // Environment commands
    TokenType["BEGIN"] = "BEGIN";
    TokenType["END"] = "END";
    // Environment types
    TokenType["ITEMIZE"] = "ITEMIZE";
    TokenType["ENUMERATE"] = "ENUMERATE";
    TokenType["TABULAR"] = "TABULAR";
    TokenType["QUOTE"] = "QUOTE";
    TokenType["LSTLISTING"] = "LSTLISTING";
    // List commands
    TokenType["ITEM"] = "ITEM";
    // Links and references
    TokenType["HREF"] = "HREF";
    // Math delimiters
    TokenType["MATH_INLINE"] = "MATH_INLINE";
    TokenType["MATH_DISPLAY"] = "MATH_DISPLAY";
    // Table commands
    TokenType["TOPRULE"] = "TOPRULE";
    TokenType["MIDRULE"] = "MIDRULE";
    TokenType["BOTTOMRULE"] = "BOTTOMRULE";
    // Line breaks and spacing
    TokenType["LINEBREAK"] = "LINEBREAK";
    TokenType["HRULE"] = "HRULE";
    // Document structure
    TokenType["DOCUMENTCLASS"] = "DOCUMENTCLASS";
    TokenType["USEPACKAGE"] = "USEPACKAGE";
    // Content types
    TokenType["TEXT"] = "TEXT";
    TokenType["COMMAND"] = "COMMAND";
    TokenType["COMMENT"] = "COMMENT";
    // Structural tokens
    TokenType["BACKSLASH"] = "BACKSLASH";
    TokenType["LBRACE"] = "LBRACE";
    TokenType["RBRACE"] = "RBRACE";
    TokenType["LBRACKET"] = "LBRACKET";
    TokenType["RBRACKET"] = "RBRACKET";
    TokenType["AMPERSAND"] = "AMPERSAND";
    TokenType["DOLLAR"] = "DOLLAR";
    TokenType["CARET"] = "CARET";
    TokenType["UNDERSCORE"] = "UNDERSCORE";
    TokenType["PERCENT"] = "PERCENT";
    // Special tokens
    TokenType["WHITESPACE"] = "WHITESPACE";
    TokenType["NEWLINE"] = "NEWLINE";
    TokenType["EOF"] = "EOF";
    TokenType["ILLEGAL"] = "ILLEGAL";
})(TokenType || (TokenType = {}));
const COMMAND_TYPES = new Set([
    TokenType.SECTION, TokenType.SUBSECTION, TokenType.SUBSUBSECTION,
    TokenType.PARAGRAPH, TokenType.SUBPARAGRAPH, TokenType.TEXTBF,
    TokenType.TEXTIT, TokenType.UNDERLINE, TokenType.SOUT,
    TokenType.TEXTSUPERSCRIPT, TokenType.TEXTSUBSCRIPT, TokenType.TEXTTT,
    TokenType.ITEM, TokenType.HREF, TokenType.LINEBREAK, TokenType.HRULE,
]);
const ENVIRONMENT_TYPES = new Set([
    TokenType.ITEMIZE, TokenType.ENUMERATE, TokenType.TABULAR,
    TokenType.QUOTE, TokenType.LSTLISTING,
]);
const STRUCTURAL_TYPES = new Set([
    TokenType.LBRACE, TokenType.RBRACE, TokenType.LBRACKET,
    TokenType.RBRACKET, TokenType.BACKSLASH, TokenType.AMPERSAND,
]);
export class Token {
    constructor(type, literal, value = '', // For commands, the content inside braces
    options = '', // For commands with optional parameters
    position = 0) {
        this.type = type;
        this.literal = literal;
        this.value = value;
        this.options = options;
        this.position = position;
        /** True if whitespace separated this token from the previous one. */
        this.spaceBefore = false;
    }
    /** True if the token is a LaTeX command. */
    isCommand() {
        return COMMAND_TYPES.has(this.type);
    }
    /** True if the token is an environment name. */
    isEnvironment() {
        return ENVIRONMENT_TYPES.has(this.type);
    }
    /** True if the token is a structural element. */
    isStructural() {
        return STRUCTURAL_TYPES.has(this.type);
    }
}
export function newToken(type, literal) {
    return new Token(type, literal);
}
export function newTokenWithValue(type, literal, value) {
    return new Token(type, literal, value);
}
export function newTokenWithOptions(type, literal, value, options) {
    return new Token(type, literal, value, options);
}
