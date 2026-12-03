export declare enum TokenType {
    SECTION = "SECTION",
    SUBSECTION = "SUBSECTION",
    SUBSUBSECTION = "SUBSUBSECTION",
    PARAGRAPH = "PARAGRAPH",
    SUBPARAGRAPH = "SUBPARAGRAPH",
    TEXTBF = "TEXTBF",// \textbf{}
    TEXTIT = "TEXTIT",// \textit{}
    UNDERLINE = "UNDERLINE",// \underline{}
    SOUT = "SOUT",// \sout{}
    TEXTSUPERSCRIPT = "TEXTSUPERSCRIPT",// \textsuperscript{}
    TEXTSUBSCRIPT = "TEXTSUBSCRIPT",// \textsubscript{}
    TEXTTT = "TEXTTT",// \texttt{}
    BEGIN = "BEGIN",// \begin{}
    END = "END",// \end{}
    ITEMIZE = "ITEMIZE",
    ENUMERATE = "ENUMERATE",
    TABULAR = "TABULAR",
    QUOTE = "QUOTE",
    LSTLISTING = "LSTLISTING",
    ITEM = "ITEM",// \item
    HREF = "HREF",// \href{}{}
    MATH_INLINE = "MATH_INLINE",// $...$
    MATH_DISPLAY = "MATH_DISPLAY",// $$...$$
    TOPRULE = "TOPRULE",
    MIDRULE = "MIDRULE",
    BOTTOMRULE = "BOTTOMRULE",
    LINEBREAK = "LINEBREAK",// \\
    HRULE = "HRULE",// \hrule
    DOCUMENTCLASS = "DOCUMENTCLASS",// \documentclass{}
    USEPACKAGE = "USEPACKAGE",// \usepackage{}
    TEXT = "TEXT",
    COMMAND = "COMMAND",
    COMMENT = "COMMENT",
    BACKSLASH = "BACKSLASH",
    LBRACE = "LBRACE",
    RBRACE = "RBRACE",
    LBRACKET = "LBRACKET",
    RBRACKET = "RBRACKET",
    AMPERSAND = "AMPERSAND",
    DOLLAR = "DOLLAR",
    CARET = "CARET",
    UNDERSCORE = "UNDERSCORE",
    PERCENT = "PERCENT",
    WHITESPACE = "WHITESPACE",
    NEWLINE = "NEWLINE",
    EOF = "EOF",
    ILLEGAL = "ILLEGAL"
}
export declare class Token {
    type: TokenType;
    literal: string;
    value: string;
    options: string;
    position: number;
    constructor(type: TokenType, literal: string, value?: string, // For commands, the content inside braces
    options?: string, // For commands with optional parameters
    position?: number);
    /** True if whitespace separated this token from the previous one. */
    spaceBefore: boolean;
    /** True if the token is a LaTeX command. */
    isCommand(): boolean;
    /** True if the token is an environment name. */
    isEnvironment(): boolean;
    /** True if the token is a structural element. */
    isStructural(): boolean;
}
export declare function newToken(type: TokenType, literal: string): Token;
export declare function newTokenWithValue(type: TokenType, literal: string, value: string): Token;
export declare function newTokenWithOptions(type: TokenType, literal: string, value: string, options: string): Token;
