import { Attributes, TokenType } from "./Token.js";
import { trimSpace } from "./strings.js";
import { renderFlow } from "./flow.js";

// Base interface for all HTML AST nodes
export interface Node {
    tokenLiteral(): string;
    toString(): string;
    renderLaTeX(): string;
}

// '' mirrors Go's zero-value TokenType (e.g. a bare HTMLNode or an out-of-range header level)
export type NodeType = TokenType | '';

export interface HTMLNodeInit {
    type?: NodeType;
    tagName?: string;
    content?: string;
    attributes?: Attributes;
    children?: Node[];
}

// Base class for all HTML nodes
export class HTMLNode implements Node {
    public type: NodeType;
    public tagName: string;
    public content: string;
    public attributes: Attributes;
    public children: Node[];

    constructor(init: HTMLNodeInit = {}) {
        this.type = init.type ?? '';
        this.tagName = init.tagName ?? '';
        this.content = init.content ?? '';
        this.attributes = init.attributes ?? {};
        this.children = init.children ?? [];
    }

    tokenLiteral(): string {
        return this.content;
    }

    toString(): string {
        return this.content;
    }

    renderLaTeX(): string {
        switch (this.type) {
            case TokenType.H1:
                return "\\section{" + this.renderChildrenLaTeX() + "}";
            case TokenType.H2:
                return "\\subsection{" + this.renderChildrenLaTeX() + "}";
            case TokenType.H3:
                return "\\subsubsection{" + this.renderChildrenLaTeX() + "}";
            case TokenType.H4:
                return "\\paragraph{" + this.renderChildrenLaTeX() + "}";
            case TokenType.H5:
            case TokenType.H6:
                return "\\subparagraph{" + this.renderChildrenLaTeX() + "}";
            case TokenType.P:
                return "\n" + this.renderChildrenLaTeX() + "\n";
            case TokenType.B:
            case TokenType.STRONG:
                return "\\textbf{" + this.renderChildrenLaTeX() + "}";
            case TokenType.I:
            case TokenType.EM:
                return "\\textit{" + this.renderChildrenLaTeX() + "}";
            case TokenType.U:
                return "\\underline{" + this.renderChildrenLaTeX() + "}";
            case TokenType.S:
                return "\\sout{" + this.renderChildrenLaTeX() + "}";
            case TokenType.SUP:
                return "\\textsuperscript{" + this.renderChildrenLaTeX() + "}";
            case TokenType.SUB:
                return "\\textsubscript{" + this.renderChildrenLaTeX() + "}";
            default:
                return this.content;
        }
    }

    // Children win; a node built with text and no children renders that text
    protected renderChildrenLaTeX(): string {
        if (this.children.length === 0) {
            return escapeLaTeX(this.content);
        }
        return this.children.map(child => child.renderLaTeX()).join("");
    }
}

// As renderChildrenLaTeX, for an element whose content starts a paragraph, or
// continues its parent's line when `lineOpen`
function renderFlowChildren(node: HTMLNode, lineOpen: boolean = false): string {
    if (node.children.length === 0) {
        return escapeLaTeX(node.content);
    }
    return renderFlow(node.children, "", renderFlowChild, lineOpen);
}

// A <p> after text in a list item or quote does not start a LaTeX paragraph,
// so it is told whether its first <br> has a line to end
function renderFlowChild(node: Node, lineOpen: boolean): string {
    return node instanceof ParagraphNode ? renderParagraph(node, lineOpen) : node.renderLaTeX();
}

function renderParagraph(node: ParagraphNode, lineOpen: boolean): string {
    const content = renderFlowChildren(node, lineOpen);
    if (trimSpace(content) === "") {
        return "";
    }
    return "\n" + content + "\n";
}

// Root HTML document
export class DocumentNode extends HTMLNode {
    constructor(children: Node[] = []) {
        super({ type: TokenType.DOCUMENT, tagName: "document", children });
    }

    renderLaTeX(): string {
        let result = "";
        result += "\\documentclass{article}\n";
        result += "\\usepackage[utf8]{inputenc}\n";
        result += "\\usepackage{ulem}\n";     // for strikethrough
        result += "\\usepackage{hyperref}\n"; // for links
        result += "\\usepackage{listings}\n"; // for code blocks
        result += "\\usepackage{booktabs}\n"; // for tables
        result += "\\usepackage{array}\n";    // for tables
        result += "\\begin{document}\n\n";

        result += renderFlow(this.children, "\n");
        result += "\\end{document}";
        return result;
    }
}

const headerTypes: { [level: number]: TokenType } = {
    1: TokenType.H1,
    2: TokenType.H2,
    3: TokenType.H3,
    4: TokenType.H4,
    5: TokenType.H5,
    6: TokenType.H6,
};

// H1-H6 tags
export class HeaderNode extends HTMLNode {
    public level: number;

    constructor(level: number, content: string = "", attributes: Attributes = {}) {
        super({
            type: headerTypes[level] ?? '',
            tagName: "h" + String.fromCharCode(48 + level),
            content,
            attributes,
        });
        this.level = level;
    }

    renderLaTeX(): string {
        switch (this.level) {
            case 1:
                return "\\section{" + this.renderChildrenLaTeX() + "}";
            case 2:
                return "\\subsection{" + this.renderChildrenLaTeX() + "}";
            case 3:
                return "\\subsubsection{" + this.renderChildrenLaTeX() + "}";
            case 4:
                return "\\paragraph{" + this.renderChildrenLaTeX() + "}";
            case 5:
            case 6:
                return "\\subparagraph{" + this.renderChildrenLaTeX() + "}";
            default:
                return this.renderChildrenLaTeX();
        }
    }
}

// P tags
export class ParagraphNode extends HTMLNode {
    constructor(content: string = "", attributes: Attributes = {}) {
        super({ type: TokenType.P, tagName: "p", content, attributes });
    }

    renderLaTeX(): string {
        return renderParagraph(this, false);
    }
}

// Plain text content
export class TextNode extends HTMLNode {
    public text: string;

    constructor(text: string) {
        super({ type: TokenType.TEXT, tagName: "text", content: text });
        this.text = text;
    }

    renderLaTeX(): string {
        return escapeLaTeX(this.text);
    }
}

// How many \texttt{} are being rendered around the current text
let typewriterDepth = 0;

// Escape special LaTeX characters.
// Order matters: backslash first to avoid double-escaping, and < > | after the
// braces so the {} that ends their commands is kept. Written raw, those three
// print as ¡ ¿ — under pdfLaTeX's default OT1 font encoding, except in
// \texttt: typewriter fonts have them in every encoding, and there the
// commands would take them from the math fonts instead.
function escapeLaTeX(text: string): string {
    const escaped = text
        .split("\\").join("\\textbackslash ")
        .split("{").join("\\{")
        .split("}").join("\\}")
        .split("$").join("\\$")
        .split("&").join("\\&")
        .split("%").join("\\%")
        .split("#").join("\\#")
        .split("^").join("\\textasciicircum ")
        .split("_").join("\\_")
        .split("~").join("\\textasciitilde ");
    if (typewriterDepth > 0) {
        return escaped;
    }
    return escaped
        .split("<").join("\\textless{}")
        .split(">").join("\\textgreater{}")
        .split("|").join("\\textbar{}");
}

function formattingTokenType(formatType: string): TokenType {
    switch (formatType.toLowerCase()) {
        case "b":
        case "strong":
            return TokenType.STRONG;
        case "i":
        case "em":
            return TokenType.EM;
        case "u":
            return TokenType.U;
        case "s":
            return TokenType.S;
        case "sup":
            return TokenType.SUP;
        case "sub":
            return TokenType.SUB;
        default:
            return TokenType.SPAN; // default fallback
    }
}

// Text formatting tags (b/strong, i/em, u, s, sup, sub)
export class FormattingNode extends HTMLNode {
    public formatType: string;

    constructor(formatType: string, content: string = "", attributes: Attributes = {}) {
        super({ type: formattingTokenType(formatType), tagName: formatType, content, attributes });
        this.formatType = formatType;
    }

    renderLaTeX(): string {
        const content = this.renderChildrenLaTeX();
        switch (this.formatType.toLowerCase()) {
            case "b":
            case "strong":
                return "\\textbf{" + content + "}";
            case "i":
            case "em":
                return "\\textit{" + content + "}";
            case "u":
                return "\\underline{" + content + "}";
            case "s":
                return "\\sout{" + content + "}";
            case "sup":
                return "\\textsuperscript{" + content + "}";
            case "sub":
                return "\\textsubscript{" + content + "}";
            default:
                return content;
        }
    }
}

const TEX_MAX_COUNTER = 2147483647;

// The counter of each enumerate level LaTeX has, and the item numbers its
// default label in the article class can print, as tectonic compiles them.
// A letter or roman numeral below 1 prints as nothing, and LaTeX stops at a
// letter below 0 or past z ("Counter too large"), runs out of memory on a
// roman numeral a million long, and stops past TeX's largest counter.
const ENUMERATE_LEVELS = [
    { counter: "enumi", min: 1 - TEX_MAX_COUNTER, max: TEX_MAX_COUNTER }, // 1.
    { counter: "enumii", min: 1, max: 26 },      // (a)
    { counter: "enumiii", min: 1, max: 100000 }, // i.
    { counter: "enumiv", min: 1, max: 26 },      // A.
];

// How many enumerate environments the list being rendered is inside of
let enumerateDepth = 0;

// An integer attribute as a browser reads it: optional whitespace, an optional
// sign and digits, ignoring what follows ("5", " -2", "+3", "5abc", "3.5")
function parseInteger(value: string | undefined): number | undefined {
    const match = /^[ \t\n\f\r]*([+-]?[0-9]+)/.exec(value ?? "");
    return match ? Number(match[1]) : undefined;
}

// What to put before each child of an <ol> so LaTeX numbers its items as HTML
// does: an item shows its own `value`, else one more than the item before it
// (one less in a `reversed` list), and the first shows the list's `start`
// (in a `reversed` list without one, the number of items). An item LaTeX would
// number the same gets nothing.
//
// A number the level cannot print is not set, so that item follows on from
// the one before it; when that cannot be printed either, it starts again at 1.
function enumerateCounters(list: ListNode): string[] {
    const level = ENUMERATE_LEVELS[enumerateDepth];
    if (level === undefined) {
        // LaTeX has no enumerate this deep, so there is no counter to set
        return list.children.map(() => "");
    }

    const items = list.children.filter((child): child is ListItemNode => child instanceof ListItemNode);
    const step = list.attributes.reversed === undefined ? 1 : -1;
    const start = parseInteger(list.attributes.start);
    let html = start ?? (step === 1 ? 1 : items.length); // the number HTML gives the next item
    let latex = 1; // the number LaTeX gives it
    // A list that none of the three attributes numbers is left as it was
    const numbered = start !== undefined || step === -1
        || items.some(item => parseInteger(item.attributes.value) !== undefined);

    return list.children.map(child => {
        if (!(child instanceof ListItemNode)) {
            return "";
        }

        let number: number;
        if (child.implied && start !== undefined) {
            // `start` is the number of the first <li>, so content before it is one back
            number = html - step;
        } else {
            number = parseInteger(child.attributes.value) ?? html;
            html = number + step;
        }
        if (number < level.min || number > level.max) {
            number = numbered && (latex < level.min || latex > level.max) ? 1 : latex;
        }

        const counter = number === latex ? "" : "\\setcounter{" + level.counter + "}{" + (number - 1) + "}\n";
        latex = number + 1;
        return counter;
    });
}

// UL and OL tags
export class ListNode extends HTMLNode {
    public ordered: boolean;
    public items: ListItemNode[] = [];

    constructor(ordered: boolean, attributes: Attributes = {}) {
        super({
            type: ordered ? TokenType.OL : TokenType.UL,
            tagName: ordered ? "ol" : "ul",
            attributes,
        });
        this.ordered = ordered;
    }

    renderLaTeX(): string {
        if (!this.ordered) {
            return "\\begin{itemize}\n" + this.children.map(child => child.renderLaTeX()).join("") + "\\end{itemize}\n";
        }

        const counters = enumerateCounters(this);
        let result = "\\begin{enumerate}\n";
        enumerateDepth++;
        try {
            this.children.forEach((child, i) => {
                result += counters[i] + child.renderLaTeX();
            });
        } finally {
            enumerateDepth--;
        }
        result += "\\end{enumerate}\n";
        return result;
    }
}

// LI tags
export class ListItemNode extends HTMLNode {
    // True for an item the parser made to hold content that is outside any <li>
    public implied = false;

    constructor(content: string = "", attributes: Attributes = {}) {
        super({ type: TokenType.LI, tagName: "li", content, attributes });
    }

    renderLaTeX(): string {
        return "\\item " + renderFlowChildren(this) + "\n";
    }
}

// A tags
export class LinkNode extends HTMLNode {
    public url: string;
    public text: string;

    constructor(url: string, text: string = "", attributes: Attributes = {}) {
        super({ type: TokenType.A, tagName: "a", content: text, attributes });
        this.url = url;
        this.text = text;
    }

    renderLaTeX(): string {
        let text = this.renderChildrenLaTeX();
        if (text === "") {
            text = this.text;
        }
        return "\\href{" + this.url + "}{" + text + "}";
    }
}

// CODE tags
export class CodeNode extends HTMLNode {
    public language: string;

    constructor(content: string = "", language: string = "", attributes: Attributes = {}) {
        super({ type: TokenType.CODE, tagName: "code", content, attributes });
        this.language = language;
    }

    renderLaTeX(): string {
        typewriterDepth++;
        try {
            return "\\texttt{" + this.renderChildrenLaTeX() + "}";
        } finally {
            typewriterDepth--;
        }
    }
}

// PRE tags (code blocks)
export class PreNode extends HTMLNode {
    public language: string;

    constructor(content: string = "", language: string = "", attributes: Attributes = {}) {
        super({ type: TokenType.PRE, tagName: "pre", content, attributes });
        this.language = language;
    }

    renderLaTeX(): string {
        // lstlisting prints its body verbatim, so it gets the plain text of the
        // descendants: LaTeX markup or escapes would show up as literal code
        let code = verbatimText(this);
        const options: string[] = [];
        const language = listingsLanguage(this.language);
        if (language !== "") {
            options.push("language=" + language);
        }
        // The listing ends at the first \end{lstlisting} in its body, so a
        // terminator in the code has its backslash typeset through an escape
        // to LaTeX, whose opening delimiter does not appear in the code
        if (code.includes(LISTING_END)) {
            let open = "(*@";
            while (code.includes(open)) {
                open += "@";
            }
            const close = "@*)";
            options.push("escapeinside={" + open + "}{" + close + "}");
            code = code.split(LISTING_END).join(open + "\\textbackslash{}" + close + LISTING_END.slice(1));
        }

        let result = "\\begin{lstlisting}";
        if (options.length > 0) {
            result += "[" + options.join(",") + "]";
        }
        result += "\n" + code + "\n" + LISTING_END + "\n";
        return result;
    }
}

const LISTING_END = "\\end{lstlisting}";

// The languages listings (as of 1.8d) loads by name alone, in lower case.
// Assembler, Basic and Lua are missing because they need a dialect, and Reduce
// because loading it fails.
const LISTINGS_LANGUAGES = new Set([
    "abap", "acm", "acmscript", "acsl", "ada", "algol", "ant", "awk", "bash", "c", "c++", "caml", "cil",
    "clean", "cobol", "comal 80", "command.com", "comsol", "csh", "delphi", "eiffel", "elan", "elisp",
    "erlang", "euphoria", "fortran", "gap", "gcl", "gnuplot", "go", "hansl", "haskell", "html", "idl",
    "inform", "java", "jvmis", "ksh", "lingo", "lisp", "llvm", "logo", "make", "mathematica", "matlab",
    "mercury", "metapost", "miranda", "mizar", "ml", "modula-2", "mupad", "nastran", "oberon-2", "ocl",
    "octave", "oorexx", "oz", "pascal", "perl", "php", "pl/i", "plasm", "postscript", "pov", "prolog",
    "promela", "pstricks", "python", "r", "rexx", "rsl", "ruby", "s", "sas", "scala", "scilab", "sh",
    "shelxl", "simula", "sparql", "sql", "swift", "tcl", "tcltk", "tex", "vbscript", "verilog", "vhdl",
    "vrml", "xml", "xslt",
]);

// Names highlighters use for a language that listings has under another name
const LISTINGS_ALIASES = new Map([
    ["py", "Python"], ["python3", "Python"], ["shell", "bash"], ["zsh", "bash"], ["cpp", "C++"],
    ["golang", "Go"], ["rb", "Ruby"], ["hs", "Haskell"], ["makefile", "make"],
]);

// The name to give listings for a code block's language, or "" when it has
// none: asking listings for a language it does not define stops the compile.
// listings matches names without regard to case, so a name it defines is
// passed through as written.
function listingsLanguage(language: string): string {
    const name = language.replace(/[A-Z]/g, c => c.toLowerCase());
    if (LISTINGS_LANGUAGES.has(name)) {
        return language;
    }
    return LISTINGS_ALIASES.get(name) ?? "";
}

// The text a node displays, without LaTeX markup or escaping
function verbatimText(node: Node): string {
    if (node instanceof TextNode) {
        return node.text;
    }
    if (node instanceof BreakNode) {
        return "\n";
    }
    if (node instanceof HTMLNode) {
        // A node built without children shows its own text (as LinkNode does)
        if (node.children.length === 0) {
            return node.content;
        }
        return node.children.map(verbatimText).join("");
    }
    return node.toString();
}

// BLOCKQUOTE tags
export class BlockquoteNode extends HTMLNode {
    constructor(content: string = "", attributes: Attributes = {}) {
        super({ type: TokenType.BLOCKQUOTE, tagName: "blockquote", content, attributes });
    }

    renderLaTeX(): string {
        return "\\begin{quote}\n" + renderFlowChildren(this) + "\n\\end{quote}\n";
    }
}

// TABLE tags
export class TableNode extends HTMLNode {
    public rows: TableRowNode[] = [];

    constructor(attributes: Attributes = {}) {
        super({ type: TokenType.TABLE, tagName: "table", attributes });
    }

    renderLaTeX(): string {
        // Content that is not a row or cell (a <caption>, stray text) can't go
        // inside the tabular, so it goes above it, as browsers render it
        let result = this.strayContent().map(node => node.renderLaTeX()).join("\n");
        if (result !== "") {
            result += "\n";
        }

        // A row without cells shows nothing, as in a browser. With no cells at
        // all there is no tabular either: LaTeX rejects an empty column spec.
        const rows = this.rows.filter(row => row.cells.length > 0);
        if (rows.length === 0) {
            return result;
        }

        // One column per cell of the widest row
        const colCount = rows.reduce((max, row) => Math.max(max, row.cells.length), 0);

        result += "\\begin{tabular}{" + "l".repeat(colCount) + "}\n";
        result += "\\toprule\n";

        rows.forEach((row, i) => {
            result += row.renderLaTeX();
            if (i === 0) {
                result += "\\midrule\n";
            }
        });

        result += "\\bottomrule\n";
        result += "\\end{tabular}\n";
        return result;
    }

    // Non-row children of the table and non-cell children of its rows, in order
    private strayContent(): Node[] {
        const stray: Node[] = [];
        for (const child of this.children) {
            if (child instanceof TableRowNode) {
                stray.push(...child.children.filter(node => !(node instanceof TableCellNode)));
            } else {
                stray.push(child);
            }
        }
        return stray;
    }
}

// TR tags
export class TableRowNode extends HTMLNode {
    public cells: TableCellNode[] = [];

    constructor(attributes: Attributes = {}) {
        super({ type: TokenType.TR, tagName: "tr", attributes });
    }

    renderLaTeX(): string {
        return this.cells.map(cell => cell.renderLaTeX()).join(" & ") + " \\\\\n";
    }
}

// TD and TH tags
export class TableCellNode extends HTMLNode {
    public isHeader: boolean;

    constructor(content: string = "", isHeader: boolean = false, attributes: Attributes = {}) {
        super({
            type: isHeader ? TokenType.TH : TokenType.TD,
            tagName: isHeader ? "th" : "td",
            content,
            attributes,
        });
        this.isHeader = isHeader;
    }

    renderLaTeX(): string {
        const content = this.children.some(child => child instanceof BreakNode)
            ? renderStackedLines(this.children)
            : this.renderChildrenLaTeX();
        if (this.isHeader) {
            return "\\textbf{" + content + "}";
        }
        return content;
    }
}

// A \\ in a table cell would end the row, so a cell with line breaks stacks its
// lines in a one-column tabular of its own
function renderStackedLines(children: Node[]): string {
    const lines = [""];
    for (const child of children) {
        if (child instanceof BreakNode) {
            lines.push("");
        } else {
            lines[lines.length - 1] += child.renderLaTeX();
        }
    }
    return "\\begin{tabular}[t]{@{}l@{}}" + lines.join("\\\\") + "\\end{tabular}";
}

// BR tags
export class BreakNode extends HTMLNode {
    constructor() {
        super({ type: TokenType.BR, tagName: "br" });
    }

    renderLaTeX(): string {
        return "\\\\\n";
    }
}

// HR tags
export class HorizontalRuleNode extends HTMLNode {
    constructor(attributes: Attributes = {}) {
        super({ type: TokenType.HR, tagName: "hr", attributes });
    }

    renderLaTeX(): string {
        return "\\hrule\n";
    }
}
