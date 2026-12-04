// AST node definitions for the LaTeX -> HTML converter.
// Ported from the Go package keystroke/latek/ast. Each node knows how to
// render itself to HTML.

import { TokenType } from './Token.js';

/** Options that change how nodes render to HTML. */
export interface RenderContext {
    /**
     * Emit math as delimited TeX text (\(...\) and \[...\]) instead of
     * <code> elements, so MathJax finds and typesets it. MathJax skips
     * <code> contents and only scans text for its configured delimiters.
     */
    mathDelimiters?: boolean;
}

export interface Node {
    tokenLiteral(): string;
    toString(): string;
    renderHTML(ctx?: RenderContext): string;
}

/** Base class for all LaTeX nodes (Go: LaTeXNode). */
export class LaTeXNode implements Node {
    constructor(
        public type: TokenType,
        public content: string = '',
        public children: Node[] = [],
    ) {}

    tokenLiteral(): string {
        return this.content;
    }

    toString(): string {
        return this.content;
    }

    renderHTML(_ctx: RenderContext = {}): string {
        return this.content;
    }

    protected renderChildrenHTML(ctx: RenderContext = {}): string {
        let result = '';
        for (const child of this.children) {
            result += child.renderHTML(ctx);
        }
        return result;
    }
}

/** Root LaTeX document. */
export class DocumentNode extends LaTeXNode {
    documentClass: string = 'article';
    packages: string[] = [];

    constructor(children: Node[]) {
        super(TokenType.EOF, '', children); // Document has no specific token type
    }

    renderHTML(ctx: RenderContext = {}): string {
        let result = '<!DOCTYPE html>\n<html>\n<head>\n';
        result += '<meta charset="UTF-8">\n';
        result += '<title>LaTeX Document</title>\n';
        result += '<style>\n';
        result += "body { font-family: 'Times New Roman', serif; margin: 40px; }\n";
        result += 'h1 { font-size: 1.5em; margin-top: 1.5em; }\n';
        result += 'h2 { font-size: 1.3em; margin-top: 1.3em; }\n';
        result += 'h3 { font-size: 1.1em; margin-top: 1.1em; }\n';
        result += "code { font-family: 'Courier New', monospace; }\n";
        result += 'pre { background-color: #f5f5f5; padding: 10px; }\n';
        result += 'blockquote { margin-left: 2em; font-style: italic; }\n';
        result += 'table { border-collapse: collapse; margin: 1em 0; }\n';
        result += 'th, td { border: 1px solid #ccc; padding: 0.5em; }\n';
        result += 'th { background-color: #f0f0f0; font-weight: bold; }\n';
        result += '</style>\n';
        result += '</head>\n<body>\n';
        result += this.renderChildrenHTML(ctx);
        result += '</body>\n</html>';
        return result;
    }
}

function sectionTokenType(level: number): TokenType {
    switch (level) {
        case 1: return TokenType.SECTION;
        case 2: return TokenType.SUBSECTION;
        case 3: return TokenType.SUBSUBSECTION;
        case 4: return TokenType.PARAGRAPH;
        case 5: return TokenType.SUBPARAGRAPH;
        // Go leaves the type as the empty string for other levels; TypeScript
        // has no empty TokenType, so ILLEGAL is used instead.
        default: return TokenType.ILLEGAL;
    }
}

/** \section, \subsection, ... */
export class SectionNode extends LaTeXNode {
    constructor(public level: number, public title: string) {
        super(sectionTokenType(level), title, []);
    }

    renderHTML(ctx: RenderContext = {}): string {
        // Map LaTeX section levels to HTML headers (capped at h6)
        const headerLevel = this.level > 6 ? 6 : this.level;
        const digit = String.fromCharCode(48 + headerLevel);
        // The parser sets children when the title has formatting commands.
        // Any other section renders its title string, and so does one whose
        // title was changed after the children were parsed from it.
        const parsed = this.children.length > 0 && this.title === this.content;
        const content = parsed ? this.renderChildrenHTML(ctx) : htmlEscape(this.title);
        return '<h' + digit + '>' + content + '</h' + digit + '>\n';
    }
}

/** Plain text content. */
export class TextNode extends LaTeXNode {
    constructor(public text: string) {
        super(TokenType.TEXT, text, []);
    }

    renderHTML(): string {
        return htmlEscape(this.text);
    }
}

/** A paragraph of inline content, ended in the source by a blank line. */
export class ParagraphNode extends LaTeXNode {
    constructor(children: Node[]) {
        super(TokenType.NEWLINE, '', children);
    }

    renderHTML(ctx: RenderContext = {}): string {
        return '<p>' + this.renderChildrenHTML(ctx) + '</p>\n';
    }
}

/** LaTeX commands with content: \textbf{}, \href{}{}, \\, \hrule, ... */
export class CommandNode extends LaTeXNode {
    constructor(
        type: TokenType,
        public command: string,
        public value: string,
        public options: string,
    ) {
        super(type, value, []);
    }

    renderHTML(ctx: RenderContext = {}): string {
        let content = this.renderChildrenHTML(ctx);
        if (content === '') {
            content = htmlEscape(this.value);
        }

        switch (this.type) {
            case TokenType.TEXTBF: return '<strong>' + content + '</strong>';
            case TokenType.TEXTIT: return '<em>' + content + '</em>';
            case TokenType.UNDERLINE: return '<u>' + content + '</u>';
            case TokenType.SOUT: return '<s>' + content + '</s>';
            case TokenType.TEXTSUPERSCRIPT: return '<sup>' + content + '</sup>';
            case TokenType.TEXTSUBSCRIPT: return '<sub>' + content + '</sub>';
            case TokenType.TEXTTT: return '<code>' + content + '</code>';
            case TokenType.HREF:
                // Ignore URL whitespace/control characters when checking schemes,
                // as browsers do. Relative URLs and fragments remain supported.
                const scheme = this.options.replace(/[\u0000-\u0020\u007f]/g, '').match(/^([a-z][a-z0-9+.-]*):/i);
                if (scheme && !/^(https?|mailto|tel)$/i.test(scheme[1])) {
                    return content;
                }
                return '<a href="' + htmlEscape(this.options) + '">' + content + '</a>';
            case TokenType.LINEBREAK: return '<br>\n';
            case TokenType.HRULE: return '<hr>\n';
            default: return content;
        }
    }
}

/** \begin{env} ... \end{env} */
export class EnvironmentNode extends LaTeXNode {
    /** The number a \setcounter gave the first \item of an enumerate. */
    start?: number;

    constructor(
        type: TokenType,
        public environment: string,
        public options: string,
    ) {
        super(type, '', []);
    }

    renderHTML(ctx: RenderContext = {}): string {
        const content = this.renderChildrenHTML(ctx);

        switch (this.environment) {
            case 'itemize':
                return '<ul>\n' + content + '</ul>\n';
            case 'enumerate':
                return '<ol' + (this.start === undefined ? '' : ' start="' + this.start + '"') + '>\n' + content + '</ol>\n';
            case 'quote':
                return '<blockquote>\n' + content + '</blockquote>\n';
            case 'verbatim': // no options, so it renders as a plain listing
            case 'lstlisting':
                if (this.options !== '') {
                    const lang = extractLanguage(this.options);
                    if (lang !== '') {
                        return '<pre><code class="language-' + htmlEscape(lang) + '">' + content + '</code></pre>\n';
                    }
                }
                return '<pre><code>' + content + '</code></pre>\n';
            case 'tabular':
                return '<table>\n' + content + '</table>\n';
            default:
                return '<div class="' + this.environment + '">\n' + content + '</div>\n';
        }
    }
}

/** \item inside a list environment. */
export class ItemNode extends LaTeXNode {
    /** The number a \setcounter gave an \item after the first of an enumerate. */
    value?: number;

    constructor() {
        super(TokenType.ITEM, '', []);
    }

    renderHTML(ctx: RenderContext = {}): string {
        const value = this.value === undefined ? '' : ' value="' + this.value + '"';
        return '<li' + value + '>' + this.renderChildrenHTML(ctx) + '</li>\n';
    }
}

/** A table row; rows are separated by \\, cells by &. */
export class TableRowNode extends LaTeXNode {
    cells: Node[] = [];

    constructor() {
        super(TokenType.AMPERSAND, '', []);
    }

    renderHTML(ctx: RenderContext = {}): string {
        let result = '<tr>';
        for (const cell of this.cells) {
            result += cell.renderHTML(ctx);
        }
        result += '</tr>\n';
        return result;
    }
}

/** A table cell. */
export class TableCellNode extends LaTeXNode {
    constructor(public isHeader: boolean) {
        super(TokenType.AMPERSAND, '', []);
    }

    renderHTML(ctx: RenderContext = {}): string {
        const content = this.renderChildrenHTML(ctx);
        if (this.isHeader) {
            return '<th>' + content + '</th>';
        }
        return '<td>' + content + '</td>';
    }
}

/** $...$ or $$...$$ */
export class MathNode extends LaTeXNode {
    constructor(content: string, public isDisplay: boolean) {
        super(isDisplay ? TokenType.MATH_DISPLAY : TokenType.MATH_INLINE, content, []);
    }

    renderHTML(ctx: RenderContext = {}): string {
        const escapedContent = htmlEscape(this.content);
        if (ctx.mathDelimiters) {
            // MathJax ignores <code> and needs delimiters in plain text.
            if (this.isDisplay) {
                return '<div class="math-display">\\[' + escapedContent + '\\]</div>\n';
            }
            return '<span class="math-inline">\\(' + escapedContent + '\\)</span>';
        }
        // Without MathJax, show the TeX source as code.
        if (this.isDisplay) {
            return '<div class="math-display"><code>' + escapedContent + '</code></div>\n';
        }
        return '<span class="math-inline"><code>' + escapedContent + '</code></span>';
    }
}

/** % comment */
export class CommentNode extends LaTeXNode {
    constructor(public comment: string) {
        super(TokenType.COMMENT, comment, []);
    }

    renderHTML(): string {
        return '<!-- ' + htmlEscape(this.comment) + ' -->\n';
    }
}

// Helper functions

export function htmlEscape(s: string): string {
    return s
        .split('&').join('&amp;')
        .split('<').join('&lt;')
        .split('>').join('&gt;')
        .split('"').join('&quot;')
        .split("'").join('&#39;');
}

/** Extracts the language from lstlisting options like "language=go" or "language = go". */
export function extractLanguage(options: string): string {
    const match = /(?:^|[\s,])language\s*=\s*([^,\]\s]+)/.exec(options);
    return match ? match[1] : '';
}
