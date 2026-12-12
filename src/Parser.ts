import { destination, Destination, normalizeLabel, References } from "./References.js";
import { autolink } from "./Autolink.js";
import { alignments, CellSource, splitRow } from "./Table.js";
import { Lexer, type ParseOptions } from "./Lexer.js";
import { SourcePosition, SourceRange, Token, TokenType } from "./Token.js";
import {
    MarkdownNode,
    HeaderNode,
    Header1Node,
    Header2Node,
    Header3Node,
    Header4Node,
    Header5Node,
    Header6Node,
    TableNode, TableRowNode, TableCellNode, TableAlignment,
    ListNode,
    ListItemNode,
    ListRelatedNode,
    ChecklistNode,
    ChecklistCheckedNode,
    BlockquoteNode,
    HorizontalRuleNode,
    LinkNode,
    ImageNode,
    BoldNode,
    ItalicNode,
    StrikethroughNode,
    InlineCodeNode,
    CodeBlockNode, DisplayMathNode,
    NewlineNode, ParagraphNode,
    DocumentNode, FootnoteReferenceNode,
    SpaceNode,
    TabNode,
    MathNode,
    SuperscriptNode,
    SubscriptNode,
    TextNode
} from "./Ast.js";

// An unparenthesized ^ or ~ operand: an optional sign, then a number or a run
// of letters and digits.
const SCRIPT_OPERAND = /^[+-]?(?:\d*\.\d+|\d+|[\p{L}\p{N}]+)/u;
const OPERAND_START = /^(?:[\p{L}\p{N}]|\.\d)/u;

// Default for the constructor's token params. Shared so each Parser doesn't allocate three.
const NO_TOKEN = new Token(TokenType.ILLEGAL, '');
const isNoToken = (token: Token) => token.type === TokenType.ILLEGAL && token.literal === '';

function located<T extends MarkdownNode>(node: T, first: Token, end = first.range?.end): T {
    if (first.range && end) node.range = { start: first.range.start, end };
    return node;
}

// Split a single-line token without losing the position of the remainder.
function advance(start: SourcePosition, length: number): SourcePosition {
    return { offset: start.offset + length, line: start.line, column: start.column + length };
}

interface ListLevel { indent: number; list: ListNode }

export interface Diagnostic {
    severity: 'warning';
    message: string;
    range: SourceRange;
}

export class Parser {
    private lexer: Lexer;
    private currentToken: Token;
    private peekToken: Token;
    private peekNextToken: Token;
    private references = new References();
    private errors: string[];
    private diagnostics: Diagnostic[] = [];
    // True once hasClosing has found no `)` on the rest of the current line,
    // so later script groups on the line don't scan it again.
    private noClosingParenthesis = false;

    constructor(lexer: Lexer, currentToken: Token = NO_TOKEN, peekToken: Token = NO_TOKEN, peekNextToken: Token = NO_TOKEN) {
        this.lexer = lexer;
        this.currentToken = currentToken;
        this.peekToken = peekToken;
        this.peekNextToken = peekNextToken;
        this.errors = [];

        // Initialize tokens if they are not provided (when only lexer is passed)
        if (isNoToken(this.currentToken) && isNoToken(this.peekToken) && isNoToken(this.peekNextToken)) {
            // Properly initialize all three tokens from the lexer
            this.currentToken = this.lexer.nextToken();
            this.peekToken = this.lexer.nextToken();
            this.peekNextToken = this.lexer.nextToken();
        }
    }

    public getErrors(): string[] {
        return this.errors;
    }

    /** Warnings in source order. Manually supplied tokens without ranges are omitted. */
    public getDiagnostics(): Diagnostic[] {
        return this.diagnostics.slice().sort((a, b) => a.range.start.offset - b.range.start.offset);
    }

    private nextToken(): void {
        if (this.currentToken.type === TokenType.NEWLINE) this.noClosingParenthesis = false;
        this.currentToken = this.peekToken;
        this.peekToken = this.peekNextToken;
        this.peekNextToken = this.lexer.nextToken();
    }

    private currentTokenIs(t: TokenType): boolean {
        return this.currentToken.type === t;
    }

    private isSpaceOrTab(token: Token): boolean {
        return token.type === TokenType.SPACE || token.type === TokenType.TAB;
    }

    private addError(message: string, token: Token): void {
        this.errors.push(message);
        if (token.range) this.diagnostics.push({ severity: 'warning', message, range: token.range });
    }

    private parseHeader(): HeaderNode {
        let header: HeaderNode;

        switch (this.currentToken.type) {
            case TokenType.HEADER1:
                header = new Header1Node(this.currentToken);
                break;
            case TokenType.HEADER2:
                header = new Header2Node(this.currentToken);
                break;
            case TokenType.HEADER3:
                header = new Header3Node(this.currentToken);
                break;
            case TokenType.HEADER4:
                header = new Header4Node(this.currentToken);
                break;
            case TokenType.HEADER5:
                header = new Header5Node(this.currentToken);
                break;
            case TokenType.HEADER6:
                header = new Header6Node(this.currentToken);
                break;
            default:
                this.addError(`expected header, got ${this.currentToken.type}`, this.currentToken);
                header = new Header1Node(this.currentToken);
                break;
        }

        this.nextToken(); // Move past header token

        this.parseLineInline(header);

        return header;
    }

    private isUnorderedMarker(t: TokenType): boolean {
        return t === TokenType.UNORDERED_LIST || t === TokenType.LIST_ITEM ||
            t === TokenType.CHECKLIST || t === TokenType.CHECKLIST_CHECKED;
    }

    // Keep one active list per indentation level. A change of marker
    // family at the same depth starts a new list under the same parent.
    private appendListItem(document: DocumentNode, levels: ListLevel[], indent: number): void {
        const ordered = this.currentTokenIs(TokenType.ORDERED_LIST);
        while (levels.length && levels[levels.length - 1].indent > indent) levels.pop();
        let level = levels[levels.length - 1];
        if (level?.indent === indent && level.list.ordered !== ordered) {
            levels.pop();
            level = levels[levels.length - 1];
        }
        if (!level || level.indent < indent) {
            const parent = level ? level.list.items[level.list.items.length - 1] : document;
            const type = ordered ? TokenType.ORDERED_LIST : TokenType.UNORDERED_LIST;
            const list = new ListNode(new Token(type, this.currentToken.literal), ordered);
            parent.children.push(list);
            level = { indent, list };
            levels.push(level);
        }
        const marker = this.currentToken;
        const item = this.parseListItem();
        level.list.items.push(item);
        const end = this.currentToken.range?.start;
        located(item, marker, end);
        // The new item extends every enclosing list and its last item.
        if (marker.range && end) {
            for (const { list } of levels) {
                const last = list.items[list.items.length - 1];
                list.range = { start: list.range?.start ?? marker.range.start, end };
                last.range = { start: last.range?.start ?? marker.range.start, end };
            }
        }
    }

    private parseListItem(): ListRelatedNode {
        const marker = this.currentToken;
        let item: ListRelatedNode;
        if (marker.type === TokenType.CHECKLIST) {
            item = new ChecklistNode(marker, '');
        } else if (marker.type === TokenType.CHECKLIST_CHECKED) {
            item = new ChecklistCheckedNode(marker, '');
        } else {
            item = new ListItemNode(marker, '');
        }
        this.nextToken(); // Move past the marker

        // The space after a checkbox stays, to separate it from the text.
        if (item instanceof ListItemNode) {
            while (this.isSpaceOrTab(this.currentToken)) {
                this.nextToken();
            }
        }

        this.parseLineInline(item);
        return item;
    }

    // Each literal can be open at most once. Keep pending delimiters as
    // text until matched, so an unmatched opener needs no AST repair.
    private parseLineInline(node: MarkdownNode): void {
        // Lists and blockquotes have an empty text child from their constructors.
        const contentStart = this.currentToken.range?.start;
        if (contentStart && (node instanceof ListRelatedNode || node instanceof BlockquoteNode)) {
            node.children[0].range = { start: contentStart, end: contentStart };
        }
        const open: { token: Token; index: number }[] = [];
        const children = node.children;
        const unmatched = (token: Token) => {
            const kind = token.type === TokenType.BOLD ? 'bold' :
                token.type === TokenType.ITALIC ? 'italic' : 'strikethrough';
            this.addError(`Unmatched ${token.literal} for ${kind} text`, token);
        };
        while (!this.currentTokenIs(TokenType.NEWLINE) && !this.currentTokenIs(TokenType.EOF)) {
            let token = this.currentToken;
            const inner = open[open.length - 1]?.token;
            if (token.type !== TokenType.BOLD && token.type !== TokenType.ITALIC &&
                token.type !== TokenType.STRIKETHROUGH) {
                const child = this.parseAutolink(inner?.literal) ?? this.parseInlineNode(inner?.type);
                children.push(located(child, token, this.currentToken.range?.start));
                continue;
            }

            // The lexer splits *** as ** then *. Close * first when it
            // belongs to the innermost span, leaving ** for its parent.
            if (token.type === TokenType.BOLD && inner?.literal === token.literal[0] &&
                this.peekToken.literal === inner.literal) {
                const first = token.range?.start;
                const end = this.peekToken.range?.end;
                this.nextToken();
                this.currentToken = token;
                token = new Token(inner.type, inner.literal);
                if (first && end) {
                    const split = advance(first, 1);
                    token.range = { start: first, end: split };
                    this.currentToken.range = { start: split, end };
                }
            } else {
                this.nextToken();
            }
            const match = open.findIndex(frame => frame.token.literal === token.literal);
            if (match < 0) {
                open.push({ token, index: children.length });
                children.push(located(new TextNode(token, token.literal), token));
                continue;
            }
            while (open.length > match + 1) unmatched(open.pop()!.token);
            const { token: start, index } = open.pop()!;
            const span = start.type === TokenType.BOLD ? new BoldNode(start, '') :
                start.type === TokenType.ITALIC ? new ItalicNode(start, '') : new StrikethroughNode(start, '');
            span.children = children.splice(index + 1);
            children[index] = located(span, start, token.range?.end);
        }
        for (const frame of open) unmatched(frame.token);
    }

    private prose(token: Token): string {
        return token.type === TokenType.TEXT && token.literal.length === 2 && token.literal[0] === '\\'
            ? token.literal[1] : token.literal;
    }

    private parseText(): TextNode {
        return new TextNode(this.currentToken, this.prose(this.currentToken));
    }

    private parseAutolink(closer?: string): LinkNode | undefined {
        const first = this.currentToken;
        if (!first.range || first.type !== TokenType.TEXT || !/^(?:<|https?:\/\/)/i.test(first.literal)) return;
        const start = first.range.start;
        const match = autolink(this.lexer.lineText(start.line), this.lexer.lineIndexOf(start), closer);
        if (!match) return;
        const end = advance(start, match.length);
        // URLs can span punctuation tokens or end part way through a text token.
        while (this.currentToken.range && this.currentToken.range.end.offset <= end.offset &&
            !this.currentTokenIs(TokenType.EOF)) this.nextToken();
        const rest = this.currentToken;
        if (rest.range && rest.range.start.offset < end.offset) {
            this.currentToken = new Token(TokenType.TEXT, rest.literal.slice(end.offset - rest.range.start.offset));
            this.currentToken.range = { start: end, end: rest.range.end };
        }
        return new LinkNode(first, match.text, match.url);
    }

    private parseInlineNode(closer: TokenType = TokenType.NEWLINE): MarkdownNode {
        switch (this.currentToken.type) {
            case TokenType.SPACE: {
                const space = new SpaceNode(this.currentToken);
                this.nextToken();
                return space;
            }
            case TokenType.TAB: {
                const tab = new TabNode(this.currentToken);
                this.nextToken();
                return tab;
            }
            case TokenType.INLINE_CODE:
                return this.parseCode();
            case TokenType.IMAGE:
            case TokenType.LEFT_BRACKET:
                return this.parseLink();
            case TokenType.MATH: {
                if (this.hasClosingMath(closer)) {
                    return this.parseMath();
                }
                // A lone $ (e.g. a price) is literal and must not swallow the closer
                const dollar = this.parseText();
                this.nextToken();
                return dollar;
            }
            case TokenType.SUPERSCRIPT:
                return this.parseSuperscript(closer);
            case TokenType.SUBSCRIPT:
                return this.parseSubscript(closer);
            default: {
                const text = this.parseText();
                this.nextToken();
                return text;
            }
        }
    }

    /**
     * True when the $ at currentToken has a closing $ before the container's
     * `closer`, the end of the line or EOF. Rewinds the lexer.
     */
    private hasClosingMath(closer: TokenType): boolean {
        // A price followed by prose and another opener is not a math span.
        // Preserve numeric expressions and legacy whitespace before closers.
        const start = this.currentToken.range?.start;
        if (start && /^\d/.test(this.peekToken.literal)) {
            const line = this.lexer.lineText(start.line);
            const rest = line.slice(this.lexer.lineIndexOf(start) + 1);
            const next = rest.indexOf('$');
            if (next > 0 && /^\d+(?:[.,]\d+)*[.,;:!?]?\s/.test(rest) &&
                /\s/.test(rest[next - 1]) && /\S/.test(rest[next + 1] ?? '')) return false;
        }
        return this.hasClosing(TokenType.MATH, closer);
    }

    // True when a `target` token follows currentToken before `closer`, the
    // end of the line or EOF. Rewinds the lexer.
    private hasClosing(target: TokenType, closer: TokenType): boolean {
        const ends = (tok: Token) =>
            tok.type === closer || tok.type === TokenType.NEWLINE || tok.type === TokenType.EOF;
        for (const tok of [this.peekToken, this.peekNextToken]) {
            if (tok.type === target) return true;
            if (ends(tok)) return false;
        }
        const state = this.lexer.saveState();
        let tok = this.lexer.nextToken();
        while (tok.type !== target && !ends(tok)) {
            tok = this.lexer.nextToken();
        }
        this.lexer.restoreState(state);
        return tok.type === target;
    }

    // True when the ( at currentToken has its ) later on the line.
    private hasClosingParenthesis(): boolean {
        if (this.noClosingParenthesis) return false;
        const found = this.hasClosing(TokenType.RIGHT_PARENTHESIS, TokenType.NEWLINE);
        this.noClosingParenthesis = !found;
        return found;
    }

    private parseBlockquote(): BlockquoteNode {
        const blockquote = new BlockquoteNode(this.currentToken, '');
        this.nextToken(); // Move past >

        // Skip the first space after > if it exists
        if (this.currentTokenIs(TokenType.SPACE)) {
            this.nextToken();
        }

        this.parseLineInline(blockquote);

        return blockquote;
    }

    private parseHorizontalRule(): HorizontalRuleNode {
        const horizontalRule = new HorizontalRuleNode(this.currentToken);
        this.nextToken();
        return horizontalRule;
    }

    // Link text and URL stop at the end of the line, so an unclosed `[`
    // can't swallow the lines (or list items) after it.
    private parseLink(): LinkNode | ImageNode | TextNode | FootnoteReferenceNode {
        const start = this.currentToken;
        const image = start.type === TokenType.IMAGE;
        this.nextToken();
        let text = '';
        let raw = start.literal;
        let brackets = 0;
        while (!this.currentTokenIs(TokenType.EOF) && !this.currentTokenIs(TokenType.NEWLINE)) {
            if (this.currentTokenIs(TokenType.RIGHT_BRACKET)) {
                if (!brackets) break;
                brackets--;
            }
            if (this.currentTokenIs(TokenType.LEFT_BRACKET) || this.currentTokenIs(TokenType.IMAGE)) brackets++;
            text += this.prose(this.currentToken);
            raw += this.currentToken.literal;
            this.nextToken();
        }
        if (!this.currentTokenIs(TokenType.RIGHT_BRACKET)) return new TextNode(start, raw);
        raw += ']';
        this.nextToken();
        const labelSource = text.includes('![') && !image ? raw.slice(1, -1) : '';
        if (!this.currentTokenIs(TokenType.LEFT_PARENTHESIS)) {
            if (!image && raw.startsWith('[^')) {
                return this.references.cite(text.slice(1)) ?? new TextNode(start, raw);
            }
            if (!this.references.links.size) return new TextNode(start, raw);
            let label = text;
            const position = this.currentToken.range?.start;
            if (position && this.currentTokenIs(TokenType.LEFT_BRACKET)) {
                const line = this.lexer.lineText(position.line);
                const suffix = /^\[([^\[\]]*)\]/.exec(line.slice(this.lexer.lineIndexOf(position)));
                if (suffix) {
                    label = suffix[1] || text;
                    // A missing full reference must not consume a subsequent inline link.
                    if (!this.references.links.has(normalizeLabel(label))) return new TextNode(start, raw);
                    raw += suffix[0];
                    const end = position.offset + suffix[0].length;
                    while (this.currentToken.range!.start.offset < end && !this.currentTokenIs(TokenType.EOF)) {
                        this.nextToken();
                    }
                }
            }
            const target = this.references.links.get(normalizeLabel(label));
            return target ? this.makeLink(start, text, labelSource, target) : new TextNode(start, raw);
        }

        // Parentheses inside a destination must balance before the outer ).
        raw += '(';
        let url = '';
        let depth = 0;
        let quote = '';
        let afterSpace = false;
        this.nextToken();
        while (!this.currentTokenIs(TokenType.EOF) && !this.currentTokenIs(TokenType.NEWLINE)) {
            const literal = this.currentToken.literal;
            // Quoted titles can contain unmatched parentheses. A
            // quote may share a TEXT token with the first or last word.
            if (quote) {
                if (literal.endsWith(quote) && literal[0] !== '\\') quote = '';
            } else if (!depth && afterSpace &&
                (literal[0] === '"' || literal[0] === "'")) {
                if (!literal.slice(1).endsWith(literal[0])) quote = literal[0];
            } else if (this.currentTokenIs(TokenType.LEFT_PARENTHESIS)) {
                depth++;
            } else if (this.currentTokenIs(TokenType.RIGHT_PARENTHESIS)) {
                if (!depth) break;
                depth--;
            }
            afterSpace = this.isSpaceOrTab(this.currentToken);
            url += this.prose(this.currentToken);
            raw += this.currentToken.literal;
            this.nextToken();
        }
        if (this.currentTokenIs(TokenType.RIGHT_PARENTHESIS)) this.nextToken();
        else if (image) return new TextNode(start, raw);

        const target = destination(url);
        if (!target && image) return new TextNode(start, raw + ')');
        return this.makeLink(start, text, labelSource, target ?? { url });
    }

    private makeLink(start: Token, text: string, labelSource: string, target: Destination): LinkNode | ImageNode {
        if (start.type === TokenType.IMAGE) return new ImageNode(start, text, target.url, target.title);
        const link = new LinkNode(start, text, target.url, target.title);
        // Only parse images in a link label. A label cannot contain another link.
        if (labelSource) {
            const label = new Parser(new Lexer(labelSource, start.range?.end));
            label.references = this.references;
            while (!label.currentTokenIs(TokenType.EOF)) {
                const first = label.currentToken;
                if (label.currentTokenIs(TokenType.IMAGE)) {
                    link.children.push(located(label.parseLink(), first, label.currentToken.range?.start));
                }
                else {
                    link.children.push(located(label.parseText(), first));
                    label.nextToken();
                }
            }
        }
        return link;
    }

    private parseMath(): MathNode {
        const opener = this.currentToken;
        const math = new MathNode(opener, '');
        this.nextToken(); // Move past opening $

        while (!this.currentTokenIs(TokenType.MATH) && !this.currentTokenIs(TokenType.EOF) && !this.currentTokenIs(TokenType.NEWLINE)) {
            const first = this.currentToken;
            switch (this.currentToken.type) {
                case TokenType.SUPERSCRIPT:
                    math.children.push(this.parseSuperscript());
                    break;
                case TokenType.SUBSCRIPT:
                    math.children.push(this.parseSubscript());
                    break;
                case TokenType.SPACE:
                    math.children.push(new SpaceNode(this.currentToken));
                    this.nextToken();
                    break;
                default:
                    math.children.push(new TextNode(this.currentToken, this.currentToken.literal));
                    this.nextToken();
                    break;
            }
            located(math.children[math.children.length - 1], first, this.currentToken.range?.start);
        }

        if (this.currentTokenIs(TokenType.MATH)) {
            this.nextToken(); // Move past closing $
        } else {
            this.addError("Unmatched $ for math expression", opener);
        }

        return math;
    }
    private parseSuperscript(closer: TokenType = TokenType.NEWLINE): SuperscriptNode | TextNode {
        const marker = this.currentToken;
        const superscriptText = this.parseScriptOperand(TokenType.SUPERSCRIPT, closer);
        return superscriptText ? new SuperscriptNode(marker, superscriptText) : new TextNode(marker, marker.literal);
    }
    private parseSubscript(closer: TokenType = TokenType.NEWLINE): SubscriptNode | TextNode {
        const marker = this.currentToken;
        const subscriptText = this.parseScriptOperand(TokenType.SUBSCRIPT, closer);
        return subscriptText ? new SubscriptNode(marker, subscriptText) : new TextNode(marker, marker.literal);
    }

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
    private parseScriptOperand(marker: TokenType, closer: TokenType): string {
        let text = '';
        this.nextToken(); // Move past ^ or ~

        if (this.currentTokenIs(TokenType.TEXT)) {
            text = this.readUnbracketedOperand();
        } else if (this.currentTokenIs(TokenType.LIST_ITEM)) {
            text = '-';
            this.nextToken();
        } else if (this.currentTokenIs(TokenType.LEFT_PARENTHESIS)) {
            if (closer !== TokenType.NEWLINE && this.hasClosingParenthesis()) {
                closer = TokenType.NEWLINE;
            }
            let depth = 0;
            do {
                if (this.currentTokenIs(TokenType.LEFT_PARENTHESIS)) depth++;
                if (this.currentTokenIs(TokenType.RIGHT_PARENTHESIS)) depth--;
                text += this.currentToken.literal;
                this.nextToken();
            } while (depth && !this.currentTokenIs(closer) && !this.currentTokenIs(TokenType.EOF) &&
                !this.currentTokenIs(TokenType.NEWLINE) && !this.currentTokenIs(TokenType.MATH));
        }

        // Paired form (e.g. H~2~O, x^2^): consume the closing marker.
        if (text !== '' && this.currentTokenIs(marker)) {
            this.nextToken();
        }

        return text;
    }

    // currentToken is TEXT. See parseScriptOperand.
    private readUnbracketedOperand(): string {
        const literal = this.currentToken.literal;

        // The lexer splits a sign from the number after it (`-2` lexes as
        // `-`, `2`), so join a lone sign with the following text token.
        if ((literal === '-' || literal === '+') && this.peekToken.type === TokenType.TEXT &&
            OPERAND_START.test(this.peekToken.literal)) {
            this.nextToken();
            return literal + this.takeOperandPrefix(this.currentToken.literal);
        }

        return this.takeOperandPrefix(literal);
    }

    // Consumes the operand at the start of `literal` (currentToken's text).
    // Any rest stays in place as a TEXT token for the caller.
    private takeOperandPrefix(literal: string): string {
        const match = SCRIPT_OPERAND.exec(literal);
        if (!match) return '';
        const operand = match[0];
        const rest = literal.slice(operand.length);
        if (rest === '') {
            this.nextToken();
        } else {
            const range = this.currentToken.range;
            this.currentToken = new Token(TokenType.TEXT, rest);
            if (range) this.currentToken.range = { start: advance(range.start, operand.length), end: range.end };
        }
        return operand;
    }

    private parseCode(): InlineCodeNode {
        const opener = this.currentToken;
        const code = new InlineCodeNode(opener, '');

        // Consume the opening `
        this.nextToken();

        // A shorter run belongs to the code, as in a double-tick span containing one tick.
        while (this.currentToken.literal !== opener.literal && !this.currentTokenIs(TokenType.EOF) &&
            !this.currentTokenIs(TokenType.NEWLINE)) {
            // In a code span a backslash is literal and cannot escape the closing tick.
            if (this.currentToken.literal === '\\`' &&
                (opener.literal.length === 1 || (this.peekToken.type === TokenType.INLINE_CODE &&
                    this.peekToken.literal.length + 1 === opener.literal.length))) {
                const slash = new TextNode(this.currentToken, '\\');
                const start = this.currentToken.range?.start;
                code.children.push(located(slash, this.currentToken, start && advance(start, 1)));
                this.nextToken();
                if (opener.literal.length > 1) this.nextToken();
                return code;
            }
            code.children.push(located(new TextNode(this.currentToken, this.currentToken.literal), this.currentToken));
            this.nextToken(); // Ensure token advancement
        }

        if (this.currentTokenIs(TokenType.INLINE_CODE)) {
            // Spaces separate a literal leading or trailing tick from the delimiter.
            const nodes = code.children;
            if (opener.literal.length > 1 && nodes[0]?.value === ' ' && nodes[nodes.length - 1]?.value === ' ' &&
                (nodes[1]?.value.startsWith('`') || nodes[nodes.length - 2]?.value.endsWith('`'))) {
                nodes.shift();
                nodes.pop();
            }
            this.nextToken(); // Consume the closing backtick
        } else {
            // Leave a NEWLINE/EOF in place so containers stop at the end of the line
            this.addError("Unmatched ` for inline code", opener);
        }

        return code;
    }

    // The lexer reads the whole fence (content and language) into one token.
    private parseCodeBlock(): CodeBlockNode {
        return new CodeBlockNode(this.currentToken, this.currentToken.literal, this.currentToken.language);
    }

    private consumeLine(): SourcePosition | undefined {
        while (!this.currentTokenIs(TokenType.NEWLINE) && !this.currentTokenIs(TokenType.EOF)) {
            this.nextToken();
        }
        const end = this.currentToken.range?.start;
        if (this.currentTokenIs(TokenType.NEWLINE)) this.nextToken();
        return end;
    }

    private parseFragment(parent: MarkdownNode, text: string, position: SourcePosition): void {
        const parser = new Parser(Lexer.inline(text, position));
        parser.references = this.references;
        parser.parseLineInline(parent);
        for (const error of parser.errors) this.errors.push(error);
        for (const warning of parser.diagnostics) this.diagnostics.push(warning);
    }

    private parseFootnotes(document: DocumentNode): void {
        // Citing another note can extend the queue. Each definition enters it
        // at most once, so circular references do not recurse.
        for (const definition of this.references.used) {
            const note = definition.node!;
            const { line, last, prefix } = definition;
            const start = this.lexer.lineStart(line);
            let end = start;
            for (let i = line; i <= last; i++) {
                const source = this.lexer.lineText(i);
                const origin = this.lexer.lineStart(i);
                const indent = i === line ? prefix : source.startsWith('\t') ? 1 : 4;
                if (i > line && note.children.length) {
                    const newline = new NewlineNode(new Token(TokenType.NEWLINE, '\n'));
                    newline.range = { start: end, end: origin };
                    note.children.push(newline);
                }
                this.parseFragment(note, source.slice(indent), advance(origin, indent));
                end = advance(origin, source.length);
            }
            note.range = { start, end };
            document.footnotes.push(note);
        }
    }

    private tableRow(cells: CellSource[], columns: TableAlignment[], header: boolean): TableRowNode {
        const start = this.currentToken.range!.start;
        const end = this.consumeLine()!;
        const row = new TableRowNode(header);
        row.range = { start, end };
        for (let i = 0; i < columns.length; i++) {
            const cell = new TableCellNode(header, columns[i]);
            const source = cells[i];
            const position = source ? advance(start, source.offset) : end;
            const text = source?.text ?? '';
            cell.range = { start: position, end: advance(position, text.length) };
            if (text) this.parseFragment(cell, text, position);
            row.children.push(cell);
        }
        return row;
    }

    private parseTable(): TableNode | undefined {
        const start = this.currentToken.range?.start;
        if (!start) return;
        const header = splitRow(this.lexer.lineText(start.line).slice(start.column - 1));
        if (!header) return;
        const columns = alignments(this.lexer.lineText(start.line + 1), header.length);
        if (!columns) return;

        const table = new TableNode();
        table.children.push(this.tableRow(header, columns, true));
        let end = this.consumeLine()!; // delimiter row
        // Bound expansion from very wide headers followed by many short rows.
        let padding = 0;
        while (!this.currentTokenIs(TokenType.EOF) && !this.currentTokenIs(TokenType.NEWLINE)) {
            if (this.references.lines.has(this.currentToken.range!.start.line)) break;
            const line = this.lexer.lineText(this.currentToken.range!.start.line);
            if (/^\s*(?:#{1,6}(?:\s|$)|>|[-*]\s|\d{1,9}\.\s|`{3,})/.test(line)) break;
            const cells = splitRow(line);
            if (!cells) break;
            padding += Math.max(0, columns.length - cells.length);
            if (padding > 10000) break;
            const row = this.tableRow(cells, columns, false);
            table.children.push(row);
            end = row.range!.end;
        }
        table.range = { start, end };
        return table;
    }

    // Hold the break until a second prose line confirms the continuation.
    // Blank lines, definitions, blocks and EOF discard it.
    private parseProseLine(document: DocumentNode, pending?: NewlineNode): NewlineNode | undefined {
        const start = this.currentToken.range?.start;
        const previous = document.children[document.children.length - 1];
        let paragraph: ParagraphNode;
        if (pending && previous instanceof ParagraphNode) {
            paragraph = previous;
            const last = paragraph.children[paragraph.children.length - 1];
            const range = last?.range;
            // An escaped backslash occupies two source units and stays literal.
            if (pending.kind === 'soft' && last?.type === TokenType.TEXT && last.value === '\\' &&
                range && range.end.offset - range.start.offset === 1 &&
                pending.range && range.end.offset === pending.range.start.offset) {
                paragraph.children.pop();
                pending.kind = 'hard';
                pending.range = { start: range.start, end: pending.range.end };
            }
            paragraph.children.push(pending);
        } else {
            paragraph = new ParagraphNode(new Token(TokenType.PARAGRAPH, ''), '');
            document.children.push(paragraph);
        }

        this.parseLineInline(paragraph);
        const end = this.currentToken.range?.start;
        if (start && end) paragraph.range = { start: paragraph.range?.start ?? start, end };
        const children = paragraph.children;
        const count = children.length;
        while (children[children.length - 1]?.type === TokenType.SPACE) children.pop();
        if (!this.currentTokenIs(TokenType.NEWLINE)) return;

        const kind = count - children.length >= 2 ? 'hard' : 'soft';
        const newline = located(new NewlineNode(this.currentToken, kind), this.currentToken);
        const last = children[children.length - 1]?.range;
        if (kind === 'hard' && newline.range && last) newline.range = { start: last.end, end: newline.range.end };
        this.nextToken();
        return newline;
    }

    public parse(options?: Pick<ParseOptions, 'paragraphs'>): DocumentNode {
        const start = this.currentToken;
        this.references.collect(this.lexer);
        const documentNode = new DocumentNode();
        if (start.type === TokenType.FRONT_MATTER && start.range) {
            documentNode.frontMatter = { raw: start.literal, range: start.range };
            this.nextToken();
        }
        const levels: ListLevel[] = [];
        const semantic = options?.paragraphs !== false;
        let pendingBreak: NewlineNode | undefined;

        while (this.currentToken.type !== TokenType.EOF) {
            if (this.references.lines.has(this.currentToken.range?.start.line ?? -1)) {
                levels.length = 0;
                pendingBreak = undefined;
                this.consumeLine();
                continue;
            }
            // Legacy mode preserves indentation outside lists.
            const lineStart = documentNode.children.length;
            let indent = 0;
            while (this.isSpaceOrTab(this.currentToken)) {
                const tab = this.currentTokenIs(TokenType.TAB);
                indent += tab ? 4 - indent % 4 : 1;
                if (!semantic) {
                    const space = tab ? new TabNode(this.currentToken) : new SpaceNode(this.currentToken);
                    documentNode.children.push(located(space, this.currentToken));
                }
                this.nextToken();
            }
            if (this.currentTokenIs(TokenType.EOF)) break;
            if (this.isUnorderedMarker(this.currentToken.type) || this.currentTokenIs(TokenType.ORDERED_LIST)) {
                documentNode.children.length = lineStart;
                pendingBreak = undefined;
                this.appendListItem(documentNode, levels, indent);
                if (this.currentTokenIs(TokenType.NEWLINE)) this.nextToken();
                continue;
            }
            levels.length = 0;
            const first = this.currentToken;
            let node: MarkdownNode | null = null;
            // Inline sub-parsers leave currentToken on the first token after
            // the construct, so the loop must not advance again for them.
            let consumedOwnTokens = false;

            switch (this.currentToken.type) {
                case TokenType.HEADER1:
                case TokenType.HEADER2:
                case TokenType.HEADER3:
                case TokenType.HEADER4:
                case TokenType.HEADER5:
                case TokenType.HEADER6:
                    node = this.parseHeader();
                    break;
                case TokenType.BLOCKQUOTE:
                    node = this.parseBlockquote();
                    break;
                case TokenType.HORIZONTAL_RULE:
                    node = this.parseHorizontalRule();
                    consumedOwnTokens = true;
                    break;
                case TokenType.NEWLINE:
                    if (!semantic) node = new NewlineNode(this.currentToken);
                    break;
                case TokenType.DISPLAY_MATH:
                    documentNode.children.length = lineStart;
                    node = new DisplayMathNode(first);
                    break;
                case TokenType.CODE_BLOCK:
                    node = this.parseCodeBlock();
                    break;
                default:
                    node = this.parseTable() ?? null;
                    if (node) documentNode.children.length = lineStart;
                    else if (!semantic) this.parseLineInline(documentNode);
                    else {
                        pendingBreak = this.parseProseLine(documentNode, pendingBreak);
                        continue;
                    }
                    consumedOwnTokens = true;
                    break;
            }

            pendingBreak = undefined;
            if (node) {
                const end = first === this.currentToken ? first.range?.end : this.currentToken.range?.start;
                documentNode.children.push(node.range ? node : located(node, first, end));
            }

            if (!consumedOwnTokens) {
                this.nextToken();
            }
        }

        this.parseFootnotes(documentNode);
        return located(documentNode, start, this.currentToken.range?.start);
    }

}
