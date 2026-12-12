import { SourcePosition, Token, TokenType } from "./Token.js";

// 1-9 digits and a dot, then a space, tab, or end of line.
const ORDERED_MARKER = /\d{1,9}\.(?=[ \t\r\n]|$)/y;

// A string that starts with a letter or digit: the characters that make an
// underscore run between them intraword.
const WORD_CHAR = /^[\p{L}\p{N}]/u;

export interface ParseOptions {
    /** Group top-level prose into paragraphs. Set false for the v1 flat AST. */
    paragraphs?: boolean;
    /** Recognize a leading pair of standalone --- lines as a metadata block. */
    frontMatter?: boolean;
}

export class Lexer {
    private metadata?: { raw: string; resume: number };
    private input: string;
    private position: number;      // current position in input (points to current char)
    private readPosition: number;  // current reading position in input (after current char)
    private ch: string;           // current char under examination
    // True until the first non-space/tab token of a line. Block markers
    // (headers, blockquotes, lists, rules, checklists) only count here.
    private atLineStart: boolean = true;

    private readonly lines = [{ normalized: 0, original: 0 }];
    private lineIndex = 0;

    constructor(input: string, private readonly origin: SourcePosition = { offset: 0, line: 1, column: 1 }, options?: ParseOptions) {
        // Keep both coordinates so a CRLF still occupies two source units.
        let removed = 0;
        const breaks = /\r\n?|\n/g;
        let match;
        while ((match = breaks.exec(input))) {
            removed += match[0].length - 1;
            this.lines.push({ normalized: breaks.lastIndex - removed, original: breaks.lastIndex });
        }
        if (options?.frontMatter && /^---(?:\r\n?|\n)/.test(input)) {
            // Locate the closing line before normalization to retain the original metadata.
            for (let i = 1; i < this.lines.length; i++) {
                const offset = this.lines[i].original;
                if (!input.startsWith('---', offset) || !['\n', '\r', undefined].includes(input[offset + 3])) continue;
                this.metadata = {
                    raw: input.slice(this.lines[1].original, offset),
                    resume: this.lines[i + 1]?.normalized ?? this.lines[i].normalized + 3,
                };
                break;
            }
        }
        // '\0' marks end of input below, so a NUL in the source would end
        // the scan early. CommonMark replaces U+0000 with U+FFFD anyway.
        // CRLF and lone CR line endings become LF, so a bare `\r` still ends a line.
        // Textarea input has neither, so skip the copies when there is nothing to replace.
        if (input.includes('\0')) input = input.replace(/\0/g, '�');
        if (input.includes('\r')) input = input.replace(/\r\n?/g, '\n');
        this.input = input;
        this.position = 0;
        this.readPosition = 0;
        this.ch = '';
        this.readChar(); // Initialize the first character
    }

    // Only scan documents with potential definitions. Reuse fence tokenization
    // so examples inside code cannot supply destinations for surrounding prose.
    public *definitionCandidates(): Generator<{ line: number; text: string }> {
        if (!this.input.includes(']:')) return;
        const scan = new Lexer(this.input, this.origin, { frontMatter: !!this.metadata });
        let previous = -1;
        for (let token = scan.nextToken(); token.type !== TokenType.EOF; token = scan.nextToken()) {
            const line = token.range!.start.line;
            if (line === previous) continue;
            previous = line;
            const text = this.lineText(line);
            if (/^ {0,3}\[/.test(text)) yield { line, text };
        }
    }

    public lineStart(line: number): SourcePosition {
        const index = line - this.origin.line;
        return { line, column: index ? 1 : this.origin.column, offset: this.origin.offset + this.lines[index].original };
    }

    /** Read a normalized source line without advancing token lookahead. */
    public lineText(line: number): string {
        const index = line - this.origin.line;
        const start = this.lines[index]?.normalized;
        if (start === undefined) return '';
        const next = this.lines[index + 1];
        return this.input.slice(start, next ? next.normalized - 1 : this.input.length);
    }

    /** Map original columns to indices in a possibly embedded line (e.g. a table cell). */
    public lineIndexOf(position: SourcePosition): number {
        return position.column - (position.line === this.origin.line ? this.origin.column : 1);
    }

    static inline(input: string, origin: SourcePosition): Lexer {
        const lexer = new Lexer(input, origin);
        lexer.atLineStart = false;
        return lexer;
    }

    /** Opaque read position, so a parser can look ahead and rewind with restoreState. */
    public saveState(): [number, number, string, boolean] {
        return [this.position, this.readPosition, this.ch, this.atLineStart];
    }

    public restoreState([position, readPosition, ch, atLineStart]: [number, number, string, boolean]): void {
        this.position = position;
        this.readPosition = readPosition;
        this.ch = ch;
        this.atLineStart = atLineStart;
    }

    private readChar(): void {
        if (this.readPosition >= this.input.length) {
            this.ch = '\0';  // EOF character
        } else {
            this.ch = this.input[this.readPosition];
        }
        this.position = this.readPosition;
        this.readPosition++;
    }

    private peekChar(): string {
        if (this.readPosition >= this.input.length) {
            return '\0';
        } else {
            return this.input[this.readPosition];
        }
    }

    private isDigit(ch: string): boolean {
        return '0' <= ch && ch <= '9';
    }

    private isBlankOrEnd(ch: string): boolean {
        return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\0';
    }

    private readText(): string {
        const position = this.position;
        while (
            this.ch !== '\0' &&
            this.ch !== '\n' &&
            this.ch !== '\r' &&
            this.ch !== '#' &&
            this.ch !== '*' &&
            this.ch !== '_' &&
            this.ch !== '~' &&
            this.ch !== '`' &&
            this.ch !== '\\' &&
            !(this.ch === '!' && this.peekChar() === '[') &&
            this.ch !== '[' &&
            this.ch !== ']' &&
            this.ch !== '(' &&
            this.ch !== ')' &&
            (this.ch !== '<' || this.position === position) &&
            this.ch !== '>' &&
            this.ch !== ' ' &&  // Count space as a separator
            this.ch !== '^' &&  // Add superscript separator
            this.ch !== '$' &&  // Add math separator
            this.ch !== '-'
        ) {
            this.readChar();
        }
        return this.input.slice(position, this.position);
    }

    private sourcePosition(): SourcePosition {
        const index = Math.min(this.position, this.input.length);
        // Lookahead can rewind the lexer. Normally the cursor stays on one line.
        while (this.lines[this.lineIndex].normalized > index) this.lineIndex--;
        while (this.lines[this.lineIndex + 1]?.normalized <= index) this.lineIndex++;
        const line = this.lines[this.lineIndex];
        const column = index - line.normalized;
        return {
            offset: this.origin.offset + line.original + column,
            line: this.origin.line + this.lineIndex,
            column: (this.lineIndex ? 1 : this.origin.column) + column,
        };
    }

    public nextToken(): Token {
        const start = this.sourcePosition();
        const token = this.readToken();
        token.range = { start, end: this.sourcePosition() };
        // A code block consumes its closing fence's newline, so the next
        // token starts a line too.
        if (token.type === TokenType.NEWLINE || token.type === TokenType.CODE_BLOCK ||
            token.type === TokenType.DISPLAY_MATH || token.type === TokenType.FRONT_MATTER) {
            this.atLineStart = true;
        } else if (token.type !== TokenType.SPACE && token.type !== TokenType.TAB) {
            this.atLineStart = false;
        }
        return token;
    }

    // Reads a run of `ch` starting at the current char, leaving the last one
    // as the current char (readToken advances past it).
    private readRun(ch: string): string {
        let run = this.ch;
        while (this.peekChar() === ch) {
            this.readChar();
            run += ch;
        }
        return run;
    }

    // A run of `_` with a letter or digit on both sides (`file_name`, `a__b`)
    // is literal text, as in CommonMark's intraword rule. Returns the run,
    // leaving its last `_` as the current char like readRun, or null when the
    // run is a delimiter.
    private readIntrawordUnderscores(): string | null {
        // Two code units each side, so an astral letter (a surrogate pair)
        // stays whole. Array.from splits by code point; a `$`-anchored class
        // would be shorter, but V8 doesn't match astral letters with one.
        const before = Array.from(this.input.slice(Math.max(0, this.position - 2), this.position)).pop();
        // Checked before scanning the run: the lexer re-enters mid-run when
        // the run is a delimiter, and rescanning its rest would be quadratic.
        if (before === undefined || !WORD_CHAR.test(before)) return null;
        let end = this.position;
        while (this.input[end] === '_') end++;
        if (!WORD_CHAR.test(this.input.slice(end, end + 2))) return null;
        const run = this.input.slice(this.position, end);
        this.readPosition = end - 1;
        this.readChar();
        return run;
    }

    // True when a block-marker char should be plain text. Off line start:
    // `C# is great`, `a > b`, `well-known`, `x - y`. At line start: `#tag`.
    // (`*` is handled in readToken.)
    private isMarkerAsText(): boolean {
        if (this.atLineStart) {
            // `#` opens a header only when followed by a space or end of line.
            if (this.ch !== '#') return false;
            let i = this.position;
            while (this.input[i] === '#') i++;
            const after = this.input[i];
            return i - this.position > 6 || !(after === undefined || after === ' ' ||
                after === '\t' || after === '\n' || after === '\r');
        }
        return this.ch === '#' || this.ch === '>' || this.ch === '-';
    }

    // At line start, a run of 3+ backticks indented 0-3 spaces opens a fenced
    // code block. The token's literal is the raw content up to a closing fence
    // of at least the same length (or EOF), with up to the opener's indent
    // removed from each line, and its language is the info string's first
    // word. Returns null when the line isn't a fence (deeper or tab indent,
    // backticks in the info string), leaving the lexer where it was.
    private readFencedCode(): Token | null {
        const input = this.input;
        const lineStart = input.lastIndexOf('\n', this.position - 1) + 1;
        const indent = this.position - lineStart;
        if (indent > 3 || !/^ *$/.test(input.slice(lineStart, this.position))) return null;
        const dedent = new RegExp(`^ {0,${indent}}`);

        let i = this.position;
        while (input[i] === '`') i++;
        const fenceLength = i - this.position;
        if (fenceLength < 3) return null;

        let lineEnd = input.indexOf('\n', i);
        if (lineEnd === -1) lineEnd = input.length;
        const info = input.slice(i, lineEnd).trim();
        if (info.includes('`')) return null;

        let content = '';
        let pos = lineEnd + 1;
        let resume = input.length;
        while (pos < input.length) {
            let end = input.indexOf('\n', pos);
            if (end === -1) end = input.length;
            const line = input.slice(pos, end).replace(/\r$/, '');
            const close = /^ {0,3}(`{3,})[ \t]*$/.exec(line);
            if (close && close[1].length >= fenceLength) {
                resume = end + 1;
                break;
            }
            content += line.replace(dedent, '') + '\n';
            pos = end + 1;
        }

        this.readPosition = resume;
        this.readChar();
        const language = info.split(/\s+/)[0] || undefined;
        return new Token(TokenType.CODE_BLOCK, content, language);
    }

    // Only standalone delimiter lines form display math. Look ahead without
    // moving the cursor until we know the opening pair has a matching close.
    private readDisplayMath(): Token | undefined {
        const delimiter = /^ {0,3}\$\$[ \t]*$/;
        const first = this.lineIndex;
        if (!delimiter.test(this.lineText(this.origin.line + first))) return;
        for (let i = first + 1; i < this.lines.length; i++) {
            const line = this.lineText(this.origin.line + i);
            if (/^ {0,3}`{3,}[^`]*$/.test(line)) break;
            if (!delimiter.test(line)) continue;
            const body = this.input.slice(this.lines[first + 1].normalized, this.lines[i].normalized);
            this.readPosition = this.lines[i + 1]?.normalized ?? this.input.length;
            this.readChar();
            return new Token(TokenType.DISPLAY_MATH, body);
        }
        // An unmatched standalone pair is literal, not empty inline math.
        this.readChar();
        this.readChar();
        return new Token(TokenType.TEXT, '$$');
    }

    private readToken(): Token {
        if (this.position === 0 && this.metadata) {
            this.readPosition = this.metadata.resume;
            this.readChar();
            return new Token(TokenType.FRONT_MATTER, this.metadata.raw);
        }
        const ch = this.ch;
        let token: Token | undefined;

        if (this.isMarkerAsText()) {
            token = new Token(TokenType.TEXT, this.readRun(this.ch));
            this.readChar();
            return token;
        }

        // Handle space before the switch statement
        if (this.ch === ' ') {
            token = new Token(TokenType.SPACE, this.ch);
            this.readChar();
            return token;
        }

        // `1. ` at line start: ordered list marker.
        if (this.atLineStart && this.isDigit(this.ch)) {
            ORDERED_MARKER.lastIndex = this.position;
            const marker = ORDERED_MARKER.exec(this.input);
            if (marker) {
                this.readPosition = this.position + marker[0].length;
                this.readChar();
                return new Token(TokenType.ORDERED_LIST, marker[0]);
            }
        }

        switch (this.ch) {
            case '#':
                // isMarkerAsText already turned runs longer than 6 into text.
                const headerSymbol = this.readRun('#');
                switch (headerSymbol.length) {
                    case 1:
                        token = new Token(TokenType.HEADER1, headerSymbol);
                        break;
                    case 2:
                        token = new Token(TokenType.HEADER2, headerSymbol);
                        break;
                    case 3:
                        token = new Token(TokenType.HEADER3, headerSymbol);
                        break;
                    case 4:
                        token = new Token(TokenType.HEADER4, headerSymbol);
                        break;
                    case 5:
                        token = new Token(TokenType.HEADER5, headerSymbol);
                        break;
                    case 6:
                        token = new Token(TokenType.HEADER6, headerSymbol);
                        break;
                }
                break;
            case '*':
                if (this.peekChar() === '*') {
                    this.readChar();
                    token = new Token(TokenType.BOLD, '**');
                } else {
                    // At line start and followed by a space: list marker.
                    // Mid-line with spaces on both sides (`a * b`): plain text.
                    // Otherwise emphasis, including the closer in `*a* b`.
                    const next = this.peekChar();
                    const prev = this.input[this.position - 1];
                    if (this.atLineStart && next === ' ') {
                        token = new Token(TokenType.UNORDERED_LIST, this.ch);
                    } else if ((prev === ' ' || prev === '\t') &&
                        (next === ' ' || next === '\t' || next === '\n' || next === '\r' || next === '\0')) {
                        token = new Token(TokenType.TEXT, this.ch);
                    } else {
                        token = new Token(TokenType.ITALIC, this.ch);
                    }
                }
                break;
            case '_':
                const intraword = this.readIntrawordUnderscores();
                if (intraword) {
                    token = new Token(TokenType.TEXT, intraword);
                    break;
                }
                if (this.peekChar() === '_') {
                    this.readChar();
                    token = new Token(TokenType.BOLD, '__');
                } else {
                    token = new Token(TokenType.ITALIC, '_');
                }
                break;
            case '~':
                if (this.peekChar() === '~') {
                    this.readChar();
                    token = new Token(TokenType.STRIKETHROUGH, '~~');
                } else {
                    token = new Token(TokenType.SUBSCRIPT, '~');
                }
                break;
            case '`':
                if (this.atLineStart) {
                    const fence = this.readFencedCode();
                    if (fence) return fence;
                }
                let backtickCount = 1;
                while (this.peekChar() === '`' && backtickCount < 3) {
                    this.readChar();
                    backtickCount++;
                }
                token = new Token(TokenType.INLINE_CODE, '`'.repeat(backtickCount));
                break;
            case '\\': {
                // Keep the source spelling for verbatim code and math.
                const next = this.peekChar();
                const escaped = /[!-/:-@[-`{-~]/.test(next);
                if (escaped) this.readChar();
                token = new Token(TokenType.TEXT, escaped ? '\\' + next : '\\');
                break;
            }
            case '!':
                if (this.peekChar() !== '[') return new Token(TokenType.TEXT, this.readText());
                this.readChar();
                token = new Token(TokenType.IMAGE, '![');
                break;
            case '[':
                token = new Token(TokenType.LEFT_BRACKET, this.ch);
                break;
            case ']':
                token = new Token(TokenType.RIGHT_BRACKET, this.ch);
                break;
            case '(':
                token = new Token(TokenType.LEFT_PARENTHESIS, this.ch);
                break;
            case ')':
                token = new Token(TokenType.RIGHT_PARENTHESIS, this.ch);
                break;
            case '{':
                token = new Token(TokenType.LEFT_BRACE, this.ch);
                break;
            case '}':
                token = new Token(TokenType.RIGHT_BRACE, this.ch);
                break;
            case '>':
                token = new Token(TokenType.BLOCKQUOTE, this.ch);
                break;
            case '$':
                if (this.atLineStart && this.peekChar() === '$') {
                    const display = this.readDisplayMath();
                    if (display) return display;
                }
                token = new Token(TokenType.MATH, this.ch);
                break;
            case '^':
                token = new Token(TokenType.SUPERSCRIPT, this.ch);
                break;
            case '-':
                let dashCount = 1;
                while (this.peekChar() === '-' && dashCount < 3) {
                    this.readChar();
                    dashCount++;
                }
                if (dashCount === 3) {
                    this.readRun('-'); // `----` and longer are one rule too
                    token = new Token(TokenType.HORIZONTAL_RULE, '---');
                } else if (dashCount === 2 || !this.isBlankOrEnd(this.peekChar())) {
                    // `-5`, `--x`: not a list marker.
                    token = new Token(TokenType.TEXT, '-'.repeat(dashCount));
                } else {
                    // `- [ ]` / `- [x]` is a checklist marker. Look ahead
                    // without consuming so `- [link](url)` keeps its `[`.
                    const box = this.input.slice(this.readPosition, this.readPosition + 4);
                    // The box must be followed by whitespace or end of line,
                    // so `- [x](url)` stays a link.
                    const afterBox = this.input[this.readPosition + 4] ?? '\0';
                    const checked = box === ' [x]' || box === ' [X]';
                    if ((checked || box === ' [ ]') && this.isBlankOrEnd(afterBox)) {
                        this.readPosition += 3;
                        this.readChar(); // now on `]`
                        token = checked
                            ? new Token(TokenType.CHECKLIST_CHECKED, '- [x]')
                            : new Token(TokenType.CHECKLIST, '- [ ]');
                    } else {
                        token = new Token(TokenType.LIST_ITEM, '-');
                    }
                }
                break;
            case '\n':
                token = new Token(TokenType.NEWLINE, this.ch);
                break;
            case ' ':
                token = new Token(TokenType.SPACE, this.ch);
                break;
            case '\t':
                token = new Token(TokenType.TAB, this.ch);
                break;
            default:
                if (this.ch === '\0') {
                    token = new Token(TokenType.EOF, '');
                } else {
                    const text = this.readText();
                    if (text) {
                        return new Token(TokenType.TEXT, text);
                    }
                }
                break;
        }
        // Only reached when no case above produced a token.
        if (!token) token = new Token(TokenType.ILLEGAL, ch);
        this.readChar();
        return token;
    }
}
