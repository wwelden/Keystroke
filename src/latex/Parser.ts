// LaTeX parser. Ported from the Go package keystroke/latek/parser.
// Builds a DocumentNode from the token stream produced by the Lexer.

import { Lexer, isLetter } from './Lexer.js';
import { Token, TokenType, newToken } from './Token.js';
import {
    Node,
    DocumentNode,
    SectionNode,
    TextNode,
    ParagraphNode,
    CommandNode,
    EnvironmentNode,
    ItemNode,
    TableRowNode,
    TableCellNode,
    MathNode,
    CommentNode,
} from './Ast.js';

/** Commands parsed as child nodes when nested inside formatting commands. */
const NESTED_COMMANDS: ReadonlySet<TokenType> = new Set([
    TokenType.TEXTBF,
    TokenType.TEXTIT,
    TokenType.UNDERLINE,
    TokenType.SOUT,
    TokenType.TEXTSUPERSCRIPT,
    TokenType.TEXTSUBSCRIPT,
    TokenType.TEXTTT,
    TokenType.HREF,
]);

const UNTERMINATED_GROUP = 'unterminated group: missing closing }';

/** Per-container state that appendElement carries between elements. */
interface FlowState {
    /** Whitespace separates the next element from the previous one. */
    space: boolean;
    /** The previous element was a newline. */
    afterNewline: boolean;
    /** A blank line came after the last appended node. */
    blankLine: boolean;
    /** Child indices that start a new paragraph. */
    breaks: Set<number>;
}

function newFlowState(): FlowState {
    return { space: false, afterNewline: false, blankLine: false, breaks: new Set() };
}

/** An itemize or enumerate environment whose content is being parsed. */
interface OpenList {
    env: EnvironmentNode;
    /** An \item has been parsed in it. */
    hasItem: boolean;
    /** The number a \setcounter gave its next \item. */
    next?: number;
}

// The counter of each enumerate level, outermost first
const ENUMERATE_COUNTERS = ['enumi', 'enumii', 'enumiii', 'enumiv'];
const TEX_MAX_COUNTER = 2147483647;

/** Rebuilds the LaTeX source of a parsed nested command for CommandNode.value. */
function commandSource(node: CommandNode): string {
    if (node.type === TokenType.HREF) {
        return '\\href{' + node.options + '}{' + node.value + '}';
    }
    const options = node.options !== '' ? '[' + node.options + ']' : '';
    return node.command + options + '{' + node.value + '}';
}

export class Parser {
    private lexer: Lexer;
    private curToken: Token;
    private peekToken: Token;
    private errors: string[];
    // Whitespace just inside the braces of the last argument read by
    // readBraceContent; it belongs outside an inline command's content.
    private braceLeadingSpace = false;
    private braceTrailingSpace = false;
    // Source range of the last peekIsOptionalBeforeBrace scan that failed:
    // from its '[' up to the token that stopped it.
    private failedScanStart = -1;
    private failedScanEnd = -1;
    // That scan stopped at a blank line, which only stops a withinParagraph scan.
    private failedScanAtBlankLine = false;
    // The itemize and enumerate environments being parsed, outermost first
    private lists: OpenList[] = [];

    constructor(lexer: Lexer) {
        this.lexer = lexer;
        this.errors = [];
        this.curToken = newToken(TokenType.ILLEGAL, '');
        this.peekToken = newToken(TokenType.ILLEGAL, '');

        // Read two tokens, so curToken and peekToken are both set
        this.nextToken();
        this.nextToken();
    }

    private nextToken(): void {
        this.curToken = this.peekToken;
        this.peekToken = this.lexer.nextToken();
    }

    getErrors(): string[] {
        return this.errors;
    }

    private peekError(t: TokenType): void {
        this.errors.push(`expected next token to be ${t}, got ${this.peekToken.type} instead`);
    }

    parseDocument(): DocumentNode {
        const children: Node[] = [];
        const flow = newFlowState();

        while (!this.curTokenIs(TokenType.EOF)) {
            const start = this.curToken;
            this.appendElement(children, this.parseElement(), start, flow);
            if (!this.stoppedOnTerminator(start)) {
                this.nextToken();
            }
        }

        return new DocumentNode(groupParagraphs(children, flow));
    }

    /**
     * Appends `node` (if any) to `children`, inserting a single space when
     * whitespace separated it from the previous inline sibling. A blank line
     * (two newlines in a row) between paragraph content instead records a
     * paragraph break in `flow.breaks` for groupParagraphs.
     */
    private appendElement(children: Node[], node: Node | null, start: Token, flow: FlowState): void {
        const isNewline = start.type === TokenType.NEWLINE;
        if (isNewline && flow.afterNewline) {
            flow.blankLine = true;
        }
        flow.afterNewline = isNewline;

        const space = flow.space || start.spaceBefore;
        if (node === null) {
            flow.space = space || isNewline;
            return;
        }
        const prev = children[children.length - 1];
        if (flow.blankLine && prev !== undefined && isParagraphContent(prev) && isParagraphContent(node)) {
            flow.breaks.add(children.length);
        } else if ((space || (node instanceof CommandNode && this.braceLeadingSpace)) && prev !== undefined && isInline(prev) && isInline(node)) {
            // \textbf{ a } spaces its content from its neighbours like "\textbf{a}" with spaces outside
            children.push(new TextNode(' '));
        }
        children.push(node);
        flow.blankLine = false;
        flow.space = node instanceof CommandNode && this.braceTrailingSpace;
    }

    /**
     * True when parsing an element advanced onto an \item or \end that it
     * left for the enclosing loop to handle; that loop must not skip past it.
     */
    private stoppedOnTerminator(start: Token): boolean {
        return this.curToken !== start && (this.curTokenIs(TokenType.ITEM) || this.curTokenIs(TokenType.END));
    }

    private parseElement(): Node | null {
        this.braceLeadingSpace = false;
        this.braceTrailingSpace = false;
        switch (this.curToken.type) {
            case TokenType.SECTION:
                return this.parseSection(1);
            case TokenType.SUBSECTION:
                return this.parseSection(2);
            case TokenType.SUBSUBSECTION:
                return this.parseSection(3);
            case TokenType.PARAGRAPH:
                return this.parseSection(4);
            case TokenType.SUBPARAGRAPH:
                return this.parseSection(5);
            case TokenType.TEXTBF:
            case TokenType.TEXTIT:
            case TokenType.UNDERLINE:
            case TokenType.SOUT:
            case TokenType.TEXTSUPERSCRIPT:
            case TokenType.TEXTSUBSCRIPT:
            case TokenType.TEXTTT:
                return this.parseCommand();
            case TokenType.BEGIN:
                return this.parseEnvironment();
            case TokenType.ITEM:
                return this.parseItem();
            case TokenType.HREF:
                return this.parseHref();
            case TokenType.LINEBREAK:
                return this.parseLineBreak();
            case TokenType.HRULE:
                return this.parseHrule();
            case TokenType.MATH_INLINE:
                return this.parseMath(false);
            case TokenType.MATH_DISPLAY:
                return this.parseMath(true);
            case TokenType.TEXT:
                return this.parseText();
            case TokenType.COMMENT:
                return this.parseComment();
            case TokenType.DOCUMENTCLASS:
            case TokenType.USEPACKAGE:
                // Skip document preamble for now
                this.skipToEndOfCommand();
                return null;
            case TokenType.NEWLINE:
            case TokenType.WHITESPACE:
                return null;
            case TokenType.COMMAND:
                return this.parseEnumerateCounter() ? null : this.parseText();
            default:
                return this.parseText();
        }
    }

    /**
     * Reads \setcounter{enumi}{4} (enumi to enumiv, a whole number) and returns
     * true; anything else is left unread. It prints nothing: the next \item of
     * the open enumerate at that level is numbered one more. With no enumerate
     * open at that level it has no effect, as the counter is reset when one begins.
     */
    private parseEnumerateCounter(): boolean {
        if (this.curToken.literal !== '\\setcounter' || !this.peekTokenIs(TokenType.LBRACE)) {
            return false;
        }
        const state = this.lexer.saveState();
        const [name, nameEnd, valueStart, value, valueEnd] = Array.from({ length: 5 }, () => this.lexer.nextToken());
        this.lexer.restoreState(state);

        const level = ENUMERATE_COUNTERS.indexOf(name.literal);
        const count = Number(value.literal);
        if (name.type !== TokenType.TEXT || level === -1 || nameEnd.type !== TokenType.RBRACE
            || valueStart.type !== TokenType.LBRACE || value.type !== TokenType.TEXT || !/^[+-]?[0-9]+$/.test(value.literal)
            || count < -TEX_MAX_COUNTER || count >= TEX_MAX_COUNTER || valueEnd.type !== TokenType.RBRACE) {
            return false;
        }

        // Leave curToken on the closing brace of the value
        for (let i = 0; i < 6; i++) {
            this.nextToken();
        }
        const list = this.lists.filter(open => open.env.environment === 'enumerate')[level];
        if (list !== undefined) {
            list.next = count + 1;
        }
        return true;
    }

    private parseSection(level: number): Node {
        // \section*{...} is the unnumbered form; the star is not part of the title.
        if (this.peekTokenIs(TokenType.TEXT) && this.peekToken.literal === '*') {
            this.nextToken();
        }
        // \section[Short]{Long}: the short title is for the table of contents
        // and running heads, so the heading shows only the long one.
        if (this.peekIsOptionalBeforeBrace(true)) {
            this.nextToken();
            this.readBracketContent();
        }
        let value = '';
        let children: Node[] = [];
        if (this.expectPeek(TokenType.LBRACE)) {
            ({ value, children } = this.parseBraceChildren(true));
        }
        // A plain title is its display text and renders from `title`, as it
        // always has. Only a title with formatting commands gets children; its
        // `title` keeps the source text, as CommandNode.value does.
        if (!children.some((child) => child instanceof CommandNode || child instanceof MathNode)) {
            return new SectionNode(level, children.join(''));
        }
        const section = new SectionNode(level, value);
        section.children = children;
        return section;
    }

    private parseCommand(mathIsLiteral = false): Node {
        const commandType = this.curToken.type;
        const command = this.curToken.literal;

        let value = '';
        let options = '';

        // Optional parameters [...]; leaves curToken on the closing ']'
        if (this.peekTokenIs(TokenType.LBRACKET)) {
            this.nextToken();
            options = this.readBracketContent();
        }

        // Mandatory parameter {...}. \texttt keeps its content literal; the
        // other formatting commands parse theirs so nested commands render.
        let children: Node[] = [];
        if (this.expectPeek(TokenType.LBRACE)) {
            if (commandType === TokenType.TEXTTT) {
                value = this.readBraceContent();
            } else {
                ({ value, children } = this.parseBraceChildren(mathIsLiteral));
            }
        }

        const node = new CommandNode(commandType, command, value, options);
        node.children = children;
        return node;
    }

    private parseEnvironment(): Node | null {
        if (!this.expectPeek(TokenType.LBRACE)) {
            return null;
        }

        const envName = this.readBraceContent();
        const envType = this.getEnvironmentType(envName);

        if (this.lexer.target === 'markdown' && (envName === 'equation' || envName === 'equation*')) {
            const env = new EnvironmentNode(envType, envName, '');
            this.parseVerbatimContent(env);
            return new MathNode(env.children.join(''), true);
        }
        // verbatim takes no options: a [ right after \begin{verbatim} is content
        if (envName === 'verbatim') {
            const env = new EnvironmentNode(envType, envName, '');
            this.parseVerbatimContent(env);
            return env;
        }

        let options = '';
        if (this.peekTokenIs(TokenType.LBRACKET)) {
            this.nextToken();
            options = this.readBracketContent();
        }

        // tabular's required column specification ({ll}, {|c|c|}) is layout,
        // not content; consume it so it doesn't land in the first cell
        if (envName === 'tabular' && this.peekTokenIs(TokenType.LBRACE)) {
            this.nextToken();
            this.readBraceContent();
        }

        const env = new EnvironmentNode(envType, envName, options);

        if (envName === 'lstlisting') {
            this.parseVerbatimContent(env);
            return env;
        }

        const isList = envName === 'itemize' || envName === 'enumerate';
        if (isList) {
            this.lists.push({ env, hasItem: false });
        }

        // Parse environment content until \end{environment}
        this.nextToken();
        const flow = newFlowState();
        let closed = false;
        while (!this.curTokenIs(TokenType.EOF)) {
            if (this.curToken.type === TokenType.END) {
                // Check if this is the matching \end
                if (this.expectPeek(TokenType.LBRACE)) {
                    const endEnvName = this.readBraceContent();
                    if (endEnvName === envName) {
                        // \end{name without its '}' still leaves the environment open
                        closed = this.curTokenIs(TokenType.RBRACE);
                        break;
                    }
                    // Drop a stray \end{other} instead of rendering it as text
                    this.errors.push(`\\end{${endEnvName}} does not match \\begin{${envName}}`);
                    this.nextToken();
                    continue;
                }
            }

            const start = this.curToken;
            const node = envName === 'tabular' ? this.parseTableContent() : this.parseElement();
            this.appendElement(env.children, node, start, flow);
            if (!this.stoppedOnTerminator(start)) {
                this.nextToken();
            }
        }
        if (!closed) {
            this.errors.push(`unterminated environment: missing \\end{${envName}}`);
        }
        if (isList) {
            this.lists.pop();
        }

        env.children = groupParagraphs(env.children, flow);
        return env;
    }

    /**
     * Reads the environment body verbatim up to \end{name}, keeping spaces and
     * line breaks. The line break after \begin{name}[...] and the one before
     * \end{name} are not part of the content.
     */
    private parseVerbatimContent(env: EnvironmentNode): void {
        // curToken is the '}' or ']' that closes the \begin line
        const start = this.curToken.position + this.curToken.literal.length;
        const terminator = '\\end{' + env.environment + '}';
        if (!this.lexer.containsFrom(start, terminator)) {
            this.errors.push(`unterminated environment: missing ${terminator}`);
        }
        const raw = this.lexer.readVerbatim(start, terminator);
        const content = raw.replace(/^[ \t]*\r?\n/, '').replace(/\r?\n[ \t]*$/, '');
        if (content !== '') {
            env.children.push(new TextNode(content));
        }

        // Resume after \end{name}; curToken stands in for its closing '}'
        this.curToken = newToken(TokenType.RBRACE, '}');
        this.peekToken = this.lexer.nextToken();
    }

    private parseTableContent(): Node | null {
        // Cells separated by &, rows by \\
        if (this.curToken.type === TokenType.LINEBREAK) {
            return null; // Empty row
        }

        const row = new TableRowNode();
        let cell = new TableCellNode(false);
        let flow = newFlowState();

        while (!this.curTokenIs(TokenType.EOF) && !this.curTokenIs(TokenType.LINEBREAK) && !this.curTokenIs(TokenType.END)) {
            if (this.curToken.type === TokenType.AMPERSAND) {
                // End current cell, start new one
                cell.children = groupParagraphs(cell.children, flow);
                row.cells.push(cell);
                row.children.push(cell);
                cell = new TableCellNode(false);
                flow = newFlowState();
            } else {
                const start = this.curToken;
                // booktabs rules (\toprule, \midrule, \bottomrule) draw lines
                // between rows; they and their optional [width] are not cell content.
                // Nor are LaTeX's own \hline and \cline{i-j} with its column range.
                let node: Node | null = null;
                if (isTableRule(start.type)) {
                    if (this.peekTokenIs(TokenType.LBRACKET)) {
                        this.nextToken();
                        this.readBracketContent();
                    }
                } else if (isCommand(start, '\\cline')) {
                    if (this.peekTokenIs(TokenType.LBRACE)) {
                        this.nextToken();
                        this.readBraceContent();
                    }
                } else if (!isCommand(start, '\\hline')) {
                    node = this.parseElement();
                }
                this.appendElement(cell.children, node, start, flow);
                if (this.stoppedOnTerminator(start)) {
                    continue;
                }
            }
            this.nextToken();
        }

        // Add the last cell
        cell.children = groupParagraphs(cell.children, flow);
        if (cell.children.length > 0 || row.cells.length > 0) {
            row.cells.push(cell);
            row.children.push(cell);
        }

        // Whitespace after the final \\ is not a row
        return row.cells.length > 0 ? row : null;
    }

    private parseItem(): Node {
        const item = new ItemNode();

        // A \setcounter before the first \item of an enumerate is where the list
        // starts; before a later one it is that item's own number
        const list = this.lists[this.lists.length - 1];
        if (list !== undefined) {
            if (list.next !== undefined && list.hasItem) {
                item.value = list.next;
            } else if (list.next !== undefined) {
                list.env.start = list.next;
            }
            list.hasItem = true;
            list.next = undefined;
        }

        // Parse content until next \item or end of environment
        this.nextToken();
        // Markdown export writes \item{} to protect leading square brackets.
        if (this.lexer.target === 'markdown' && this.curTokenIs(TokenType.LBRACE) && this.peekTokenIs(TokenType.RBRACE)) {
            this.nextToken();
            this.nextToken();
        }
        const flow = newFlowState();
        while (!this.curTokenIs(TokenType.EOF) && !this.curTokenIs(TokenType.ITEM) && !this.curTokenIs(TokenType.END)) {
            const start = this.curToken;
            this.appendElement(item.children, this.parseElement(), start, flow);
            if (this.curTokenIs(TokenType.EOF) || this.curTokenIs(TokenType.ITEM) || this.curTokenIs(TokenType.END)) {
                break;
            }
            this.nextToken();
        }

        // The current token is left on \item, \end or EOF for the caller
        item.children = groupParagraphs(item.children, flow);
        return item;
    }

    private parseHref(mathIsLiteral = false): Node {
        let url = '';
        let text = '';

        if (this.expectPeek(TokenType.LBRACE)) {
            url = this.readBraceContent();
        }
        let children: Node[] = [];
        if (this.expectPeek(TokenType.LBRACE)) {
            ({ value: text, children } = this.parseBraceChildren(mathIsLiteral));
        }

        const node = new CommandNode(TokenType.HREF, 'href', text, url);
        node.children = children;
        return node;
    }

    private parseLineBreak(): Node {
        return new CommandNode(TokenType.LINEBREAK, '\\\\', '', '');
    }

    private parseHrule(): Node {
        return new CommandNode(TokenType.HRULE, 'hrule', '', '');
    }

    private parseMath(isDisplay: boolean): Node {
        const open = this.curToken.literal;
        const close = open === '\\(' ? '\\)' : open === '\\[' ? '\\]' : open;
        let content = '';

        // Move past the opening delimiter
        this.nextToken();

        // Read until the closing delimiter (left as curToken for the caller)
        while (!this.curTokenIs(TokenType.EOF) && this.curToken.literal !== close) {
            if (this.curToken.spaceBefore && content !== '') {
                content += ' ';
            }
            content += this.curToken.literal;
            this.nextToken();
        }
        if (this.curTokenIs(TokenType.EOF)) {
            this.errors.push(`unterminated ${isDisplay ? 'display' : 'inline'} math: missing closing ${close}`);
        }

        return new MathNode(content, isDisplay);
    }

    private parseText(): Node {
        return new TextNode(displayText(this.curToken));
    }

    private parseComment(): Node {
        return new CommentNode(this.curToken.literal);
    }

    private getEnvironmentType(envName: string): TokenType {
        switch (envName) {
            case 'itemize': return TokenType.ITEMIZE;
            case 'enumerate': return TokenType.ENUMERATE;
            case 'tabular': return TokenType.TABULAR;
            case 'quote': return TokenType.QUOTE;
            case 'lstlisting': return TokenType.LSTLISTING;
            default: return TokenType.BEGIN; // Generic environment
        }
    }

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
    private parseBraceChildren(mathIsLiteral = false): { value: string; children: Node[] } {
        const children: Node[] = [];
        if (this.curToken.type !== TokenType.LBRACE) {
            return { value: '', children };
        }

        let value = '';
        let text = '';
        let braceCount = 1;
        let prev: Token | null = null;

        this.nextToken(); // Move past opening brace
        // Whitespace just inside the braces, as in readBraceContent. Kept in
        // locals until the end because nested commands reset the fields.
        const leadingSpace = this.curToken.spaceBefore && !this.curTokenIs(TokenType.RBRACE);
        let trailingSpace = false;
        let spaceAfterCommand = false;
        // The delimiter that closes the math being read, as in parseMath
        let mathEnd: TokenType | null = null;

        while (!this.curTokenIs(TokenType.EOF)) {
            const tok = this.curToken;
            if (tok.type === TokenType.RBRACE && braceCount === 1) {
                trailingSpace = tok.spaceBefore;
                break;
            }
            const inMath = mathEnd !== null;
            if (mathIsLiteral && (tok.type === TokenType.MATH_INLINE || tok.type === TokenType.MATH_DISPLAY)) {
                if (mathEnd === null) {
                    mathEnd = tok.type;
                } else if (tok.type === mathEnd) {
                    mathEnd = null;
                }
            }

            if (prev !== null && (this.lexer.target === 'markdown' ? tok.spaceBefore : tok.position > prev.position + prev.literal.length)) {
                value += ' ';
                text += ' ';
            }

            // Whitespace just inside the previous nested command's closing brace
            if (spaceAfterCommand && text === '') {
                text = ' ';
            }
            spaceAfterCommand = false;

            // Check membership first: the optional-argument lookahead scans ahead
            const isNestedCommand = !inMath && NESTED_COMMANDS.has(tok.type) && (this.peekTokenIs(TokenType.LBRACE) ||
                (tok.type !== TokenType.HREF && this.peekIsOptionalBeforeBrace()));
            if (this.lexer.target === 'markdown' && (tok.type === TokenType.MATH_INLINE || tok.type === TokenType.MATH_DISPLAY)) {
                if (text) children.push(new TextNode(text));
                text = '';
                const math = this.parseMath(tok.type === TokenType.MATH_DISPLAY);
                children.push(math);
                value += tok.literal + math.tokenLiteral() + this.curToken.literal;
                mathEnd = null;
            } else if (isNestedCommand) {
                const node = (tok.type === TokenType.HREF ? this.parseHref(mathIsLiteral) : this.parseCommand(mathIsLiteral)) as CommandNode;
                // \textit{ b } spaces itself from its siblings, as appendElement does at top level
                if (this.braceLeadingSpace && (text !== '' || children.length > 0) && !text.endsWith(' ')) {
                    text += ' ';
                }
                if (text !== '') {
                    children.push(new TextNode(text));
                    text = '';
                }
                children.push(node);
                value += commandSource(node);
                spaceAfterCommand = this.braceTrailingSpace;
            } else {
                if (tok.type === TokenType.LBRACE) {
                    braceCount++;
                } else if (tok.type === TokenType.RBRACE) {
                    braceCount--;
                }
                value += tok.literal;
                // Math keeps a symbol command as its source, as parseMath does
                text += inMath && isSymbolCommand(tok) ? tok.literal : displayText(tok);
            }

            prev = this.curToken;
            this.nextToken();
        }

        if (this.curTokenIs(TokenType.EOF)) {
            this.errors.push(UNTERMINATED_GROUP);
        }
        if (text !== '') {
            children.push(new TextNode(text));
        }
        this.braceLeadingSpace = leadingSpace;
        this.braceTrailingSpace = trailingSpace;
        return { value, children };
    }

    /**
     * True when peekToken opens an optional argument whose closing ']' is
     * followed by a mandatory '{', as parseCommand expects. Rewinds the lexer.
     * With `withinParagraph`, the ']' must come before the next blank line.
     */
    private peekIsOptionalBeforeBrace(withinParagraph = false): boolean {
        if (!this.peekTokenIs(TokenType.LBRACKET)) {
            return false;
        }
        // A '[' inside the last failed scan runs into the same stopping token,
        // so it fails the same way. Scanning again from each one made a run
        // of unclosed brackets quadratic (#121). A scan that goes past blank
        // lines can't reuse one that stopped at a blank line.
        const start = this.peekToken.position;
        if (start >= this.failedScanStart && start < this.failedScanEnd && (withinParagraph || !this.failedScanAtBlankLine)) {
            return false;
        }
        const state = this.lexer.saveState();
        let tok = this.lexer.nextToken();
        let atBlankLine = false;
        while (tok.type !== TokenType.RBRACKET && tok.type !== TokenType.RBRACE && tok.type !== TokenType.EOF) {
            const next = this.lexer.nextToken();
            atBlankLine = withinParagraph && tok.type === TokenType.NEWLINE && next.type === TokenType.NEWLINE;
            tok = next;
            if (atBlankLine) {
                break;
            }
        }
        const result = !atBlankLine && tok.type === TokenType.RBRACKET && this.lexer.nextToken().type === TokenType.LBRACE;
        this.lexer.restoreState(state);
        if (!result) {
            this.failedScanStart = start;
            this.failedScanEnd = tok.position;
            this.failedScanAtBlankLine = atBlankLine;
        }
        return result;
    }

    private readBraceContent(): string {
        // curToken must be LBRACE; content is rebuilt from tokens
        if (this.curToken.type !== TokenType.LBRACE) {
            return '';
        }

        let content = '';
        let braceCount = 1;

        this.nextToken(); // Move past opening brace
        this.braceLeadingSpace = this.curToken.spaceBefore && !this.curTokenIs(TokenType.RBRACE);
        this.braceTrailingSpace = false;

        while (!this.curTokenIs(TokenType.EOF) && braceCount > 0) {
            if (this.curToken.type === TokenType.LBRACE) {
                braceCount++;
            } else if (this.curToken.type === TokenType.RBRACE) {
                braceCount--;
                if (braceCount === 0) {
                    this.braceTrailingSpace = this.curToken.spaceBefore;
                }
            }
            if (braceCount > 0) {
                // Re-insert the whitespace the lexer skipped before this token
                if (this.curToken.spaceBefore && content !== '') {
                    content += ' ';
                }
                content += displayText(this.curToken);
                this.nextToken();
            }
        }
        if (braceCount > 0) {
            this.errors.push(UNTERMINATED_GROUP);
        }

        return content;
    }

    private readBracketContent(): string {
        if (this.curToken.type !== TokenType.LBRACKET) {
            return '';
        }

        let content = '';
        this.nextToken(); // Move past opening bracket

        while (!this.curTokenIs(TokenType.EOF) && !this.curTokenIs(TokenType.RBRACKET)) {
            if (this.curToken.spaceBefore && content !== '') {
                content += ' ';
            }
            content += this.curToken.literal;
            this.nextToken();
        }

        if (this.curTokenIs(TokenType.EOF)) {
            this.errors.push('unterminated optional argument: missing closing ]');
        }

        // The closing bracket is left as curToken for the caller
        return content;
    }

    private skipToEndOfCommand(): void {
        // Skip optional parameters
        while (this.peekTokenIs(TokenType.LBRACKET)) {
            this.nextToken();
            this.readBracketContent();
        }

        // Skip mandatory parameters
        while (this.peekTokenIs(TokenType.LBRACE)) {
            this.nextToken();
            this.readBraceContent();
        }
    }

    private curTokenIs(t: TokenType): boolean {
        return this.curToken.type === t;
    }

    private peekTokenIs(t: TokenType): boolean {
        return this.peekToken.type === t;
    }

    private expectPeek(t: TokenType): boolean {
        if (this.peekTokenIs(t)) {
            this.nextToken();
            return true;
        }
        this.peekError(t);
        return false;
    }
}

/** The text a token displays: an escaped character (\%) shows without its backslash. */
function displayText(tok: Token): string {
    return tok.type === TokenType.TEXT && tok.value !== '' ? tok.value : tok.literal;
}

/** True for a symbol command (\textbackslash), not an escaped character (\%). */
function isSymbolCommand(tok: Token): boolean {
    return tok.type === TokenType.TEXT && tok.value !== '' && isLetter(tok.literal[1]);
}

function isTableRule(type: TokenType): boolean {
    return type === TokenType.TOPRULE || type === TokenType.MIDRULE || type === TokenType.BOTTOMRULE;
}

/** True for a command the lexer has no token type for, such as \hline. */
function isCommand(tok: Token, command: string): boolean {
    return tok.type === TokenType.COMMAND && tok.literal === command;
}

/** Nodes that flow inline with text, so whitespace between them is kept. */
function isInline(node: Node): boolean {
    if (node instanceof TextNode) {
        return true;
    }
    if (node instanceof MathNode) {
        return !node.isDisplay;
    }
    if (node instanceof CommandNode) {
        return node.type !== TokenType.LINEBREAK && node.type !== TokenType.HRULE;
    }
    return false;
}

/** True for nodes that belong inside a paragraph: inline content, \\ and comments. */
function isParagraphContent(node: Node): boolean {
    return isInline(node) || node instanceof CommentNode ||
        (node instanceof CommandNode && node.type === TokenType.LINEBREAK);
}

/**
 * Wraps each run of paragraph content in a ParagraphNode when blank lines
 * split the container into paragraphs. A container without a paragraph break
 * keeps its children as they are. `flow.breaks` holds the child indices that
 * start a new paragraph.
 */
function groupParagraphs(children: Node[], flow: FlowState): Node[] {
    if (flow.breaks.size === 0) {
        return children;
    }
    const result: Node[] = [];
    let run: Node[] = [];
    const flush = (): void => {
        if (run.some(isInline)) {
            result.push(new ParagraphNode(run));
        } else {
            result.push(...run);
        }
        run = [];
    };
    children.forEach((child, i) => {
        if (flow.breaks.has(i)) {
            flush();
        }
        if (isParagraphContent(child)) {
            run.push(child);
        } else {
            flush();
            result.push(child);
        }
    });
    flush();
    return result;
}
