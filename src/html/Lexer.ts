import { Token, TokenType, newToken } from "./Token.js";
import { trimSpace } from "./strings.js";

const EOF_CHAR = '\0';

// Maps lower-cased HTML tag names to their token types
const tagTokenTypes: { [tag: string]: TokenType } = {
    h1: TokenType.H1,
    h2: TokenType.H2,
    h3: TokenType.H3,
    h4: TokenType.H4,
    h5: TokenType.H5,
    h6: TokenType.H6,
    p: TokenType.P,
    div: TokenType.DIV,
    span: TokenType.SPAN,
    b: TokenType.B,
    strong: TokenType.STRONG,
    i: TokenType.I,
    em: TokenType.EM,
    u: TokenType.U,
    s: TokenType.S,
    sup: TokenType.SUP,
    sub: TokenType.SUB,
    ul: TokenType.UL,
    ol: TokenType.OL,
    li: TokenType.LI,
    a: TokenType.A,
    img: TokenType.IMG,
    code: TokenType.CODE,
    pre: TokenType.PRE,
    table: TokenType.TABLE,
    tr: TokenType.TR,
    td: TokenType.TD,
    th: TokenType.TH,
    thead: TokenType.THEAD,
    tbody: TokenType.TBODY,
    blockquote: TokenType.BLOCKQUOTE,
    hr: TokenType.HR,
    br: TokenType.BR,
};

// Named character references: the markup escapes, common typographic
// punctuation and symbols, and (added below) HTML's Latin-1 names. Names are
// case-sensitive. A name not listed here stays as written.
const htmlEntities: { [entity: string]: string } = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&apos;': "'",
    '&ensp;': '\u2002',
    '&emsp;': '\u2003',
    '&thinsp;': '\u2009',
    '&ndash;': '\u2013',
    '&mdash;': '\u2014',
    '&lsquo;': '\u2018',
    '&rsquo;': '\u2019',
    '&sbquo;': '\u201A',
    '&ldquo;': '\u201C',
    '&rdquo;': '\u201D',
    '&bdquo;': '\u201E',
    '&dagger;': '\u2020',
    '&Dagger;': '\u2021',
    '&bull;': '\u2022',
    '&hellip;': '\u2026',
    '&permil;': '\u2030',
    '&prime;': '\u2032',
    '&Prime;': '\u2033',
    '&lsaquo;': '\u2039',
    '&rsaquo;': '\u203A',
    '&euro;': '\u20AC',
    '&trade;': '\u2122',
    '&larr;': '\u2190',
    '&uarr;': '\u2191',
    '&rarr;': '\u2192',
    '&darr;': '\u2193',
    '&minus;': '\u2212',
    // the remaining characters that &#128;-&#159; decode to (see below)
    '&OElig;': '\u0152',
    '&oelig;': '\u0153',
    '&Scaron;': '\u0160',
    '&scaron;': '\u0161',
    '&Yuml;': '\u0178',
    '&fnof;': '\u0192',
    '&circ;': '\u02C6',
    '&tilde;': '\u02DC',
};

// HTML's Latin-1 names in code point order: &nbsp; is U+00A0, &yuml; is U+00FF
const LATIN1_ENTITY_NAMES =
    'nbsp iexcl cent pound curren yen brvbar sect uml copy ordf laquo not shy reg macr ' +
    'deg plusmn sup2 sup3 acute micro para middot cedil sup1 ordm raquo frac14 frac12 frac34 iquest ' +
    'Agrave Aacute Acirc Atilde Auml Aring AElig Ccedil Egrave Eacute Ecirc Euml Igrave Iacute Icirc Iuml ' +
    'ETH Ntilde Ograve Oacute Ocirc Otilde Ouml times Oslash Ugrave Uacute Ucirc Uuml Yacute THORN szlig ' +
    'agrave aacute acirc atilde auml aring aelig ccedil egrave eacute ecirc euml igrave iacute icirc iuml ' +
    'eth ntilde ograve oacute ocirc otilde ouml divide oslash ugrave uacute ucirc uuml yacute thorn yuml';
LATIN1_ENTITY_NAMES.split(' ').forEach((name, i) => {
    htmlEntities['&' + name + ';'] = String.fromCharCode(0xA0 + i);
});

// &#128; to &#159; name C1 control characters, but HTML decodes them as the
// Windows-1252 characters at those positions (&#151; is an em dash)
const WINDOWS_1252_C1 =
    '\u20AC\u0081\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u008D\u017D\u008F' +
    '\u0090\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u009D\u017E\u0178';

const NUMERIC_REFERENCE = /^&#(?:([0-9]+)|[xX]([0-9a-fA-F]+));$/;

// The characters that end a tag name. A quote ends it too, so that the scan
// for the tag's closing '>' sees every quote and can pair them.
const TAG_NAME_END = /[\t\n\f\r />"']/;

// <script> and <style> hold code and <title> names the page: none of it is
// document text, and a '<' inside is not a tag. The opening tag must carry
// the whole name (<style-guide> is another element).
const RAW_TEXT_OPENING_TAG = /^<(script|style|title)[\t\n\f\r />]/i;

// Where each element's content ends: its closing tag, in any letter case
const RAW_TEXT_END: { [tag: string]: RegExp } = {
    script: /<\/script[\t\n\f\r />]/gi,
    style: /<\/style[\t\n\f\r />]/gi,
    title: /<\/title[\t\n\f\r />]/gi,
};

// Decodes one character reference candidate ('&' through ';'): a name from the
// table, or a numeric reference (&#N; decimal, &#xN; hex). Code points that
// cannot be a character (0, surrogates, above U+10FFFF) become U+FFFD.
// Anything else is not a reference and is returned as written.
function decodeCharacterReference(reference: string): string {
    if (Object.prototype.hasOwnProperty.call(htmlEntities, reference)) {
        return htmlEntities[reference];
    }
    const numeric = NUMERIC_REFERENCE.exec(reference);
    if (numeric === null) {
        return reference;
    }
    const code = numeric[1] !== undefined ? parseInt(numeric[1], 10) : parseInt(numeric[2], 16);
    if (code === 0 || code > 0x10FFFF || (code >= 0xD800 && code <= 0xDFFF)) {
        return '\uFFFD';
    }
    if (code >= 0x80 && code <= 0x9F) {
        return WINDOWS_1252_C1[code - 0x80];
    }
    return String.fromCodePoint(code);
}

// Decodes the character references in an attribute value, using the same
// rules as text: a candidate is '&', then characters up to a ';'
export function decodeHTMLEntities(value: string): string {
    return value.replace(/&[^;<&\s]*;/g, reference => decodeCharacterReference(reference));
}

export function isLetter(ch: string): boolean {
    return ('a' <= ch && ch <= 'z') || ('A' <= ch && ch <= 'Z') || ch === '_';
}

export function isDigit(ch: string): boolean {
    return '0' <= ch && ch <= '9';
}

export function isAlphaNumeric(ch: string): boolean {
    return isLetter(ch) || isDigit(ch);
}

export class Lexer {
    private input: string;
    private position: number;      // current position in input (points to current char)
    private readPosition: number;  // current reading position in input (after current char)
    private ch: string;            // current char under examination ('\0' at EOF)
    private unclosedRawText = new Set<string>(); // raw-text tags with no closing tag in the rest of the input

    constructor(input: string) {
        // '\0' marks end of input below, so a NUL in the source would end the
        // scan early. Drop it everywhere: U+FFFD in its place would not
        // compile under pdfLaTeX.
        this.input = input.includes('\0') ? input.replace(/\0/g, '') : input;
        this.position = 0;
        this.readPosition = 0;
        this.ch = EOF_CHAR;
        this.readChar();
    }

    private readChar(): void {
        if (this.readPosition >= this.input.length) {
            this.ch = EOF_CHAR;
        } else {
            this.ch = this.input[this.readPosition];
        }
        this.position = this.readPosition;
        this.readPosition++;
    }

    private peekChar(): string {
        if (this.readPosition >= this.input.length) {
            return EOF_CHAR;
        }
        return this.input[this.readPosition];
    }

    // Returns the next token: a tag, a text run (whitespace and all, entities
    // decoded), or EOF. Tags without a LaTeX mapping lex as TAG_OPEN / TAG_CLOSE.
    // The content of <script>, <style> and <title> produces no token.
    public nextToken(): Token {
        if (this.ch === EOF_CHAR) {
            return newToken(TokenType.EOF, '');
        }

        if (!this.atTagStart()) {
            return newToken(TokenType.TEXT, this.readTextRun());
        }

        let tok: Token;
        if (this.peekChar() === '/') {
            this.readChar();
            tok = this.readClosingTag();
            this.readChar(); // skip '>'
        } else {
            tok = this.readOpeningTag();
            this.readChar(); // skip '>'
            this.skipRawText(tok.literal);
        }
        return tok;
    }

    // After a <script>, <style> or <title> opening tag, skips the element's
    // content: everything up to its closing tag. A self-closing tag (XHTML)
    // has no content. With no closing tag there is no telling where the
    // content ends, so nothing is skipped and the rest lexes as usual.
    private skipRawText(openingTag: string): void {
        const match = RAW_TEXT_OPENING_TAG.exec(openingTag);
        if (match === null || openingTag.endsWith('/>')) {
            return;
        }
        const tag = match[1].toLowerCase();
        if (this.unclosedRawText.has(tag)) {
            return;
        }
        const end = RAW_TEXT_END[tag];
        end.lastIndex = this.position;
        const found = end.exec(this.input);
        if (found === null) {
            // No closing tag from here on: don't search again, so that many
            // unclosed tags still lex in linear time
            this.unclosedRawText.add(tag);
            return;
        }
        this.readPosition = found.index;
        this.readChar();
    }

    // A '<' only starts a tag when followed by a letter, '/' or '!' (comments,
    // doctype); otherwise it is literal text, as in "1 < 2".
    private atTagStart(): boolean {
        if (this.ch !== '<') {
            return false;
        }
        const next = this.peekChar();
        return isLetter(next) || next === '/' || next === '!';
    }

    private readOpeningTag(): Token {
        const position = this.position;

        // Comment: runs to "-->" (it may contain '>'); leave the final '>' for nextToken
        if (this.input.startsWith('<!--', position)) {
            const end = this.input.indexOf('-->', position + 2);
            const last = end === -1 ? this.input.length : end + 2;
            while (this.position < last && this.ch !== EOF_CHAR) {
                this.readChar();
            }
            return newToken(TokenType.TAG_OPEN, this.input.slice(position, this.readPosition));
        }

        this.readChar(); // skip '<'

        const tagName = this.readTagName();

        this.skipWhitespace();

        // Self-closing tag: leave the final '>' for nextToken to consume
        if (this.ch === '/' && this.peekChar() === '>') {
            this.readChar(); // skip '/'
            return newToken(this.tagTokenType(tagName, TokenType.TAG_OPEN), this.input.slice(position, this.readPosition));
        }

        // A '>' inside a quoted attribute value is not the end of the tag.
        // Comments and <!...> declarations have no attributes, so they end at the first '>'.
        const isDeclaration = this.input[position + 1] === '!';
        let quote = '';
        while (this.ch !== EOF_CHAR) {
            if (isDeclaration) {
                if (this.ch === '>') break;
            } else if (quote !== '') {
                if (this.ch === quote) quote = '';
            } else if (this.ch === '"' || this.ch === "'") {
                quote = this.ch;
            } else if (this.ch === '>') {
                break;
            }
            this.readChar();
        }

        return newToken(this.tagTokenType(tagName, TokenType.TAG_OPEN), this.input.slice(position, this.readPosition));
    }

    private readClosingTag(): Token {
        const position = this.position - 1; // Include the '<' before '/'

        this.readChar(); // skip '/'

        const tagName = this.readTagName();

        // Skip to '>'
        while (this.ch !== '>' && this.ch !== EOF_CHAR) {
            this.readChar();
        }

        return newToken(this.tagTokenType(tagName, TokenType.TAG_CLOSE), this.input.slice(position, this.readPosition));
    }

    // Like getTokenTypeFromTag, but unknown tags get `unknown` instead of TEXT
    private tagTokenType(tagName: string, unknown: TokenType): TokenType {
        const type = this.getTokenTypeFromTag(tagName);
        return type === TokenType.TEXT ? unknown : type;
    }

    // A tag name runs to whitespace, '/', '>' or a quote, so <a-widget> is
    // its own element, not <a>
    private readTagName(): string {
        const position = this.position;
        while (this.ch !== EOF_CHAR && !TAG_NAME_END.test(this.ch)) {
            this.readChar();
        }
        return this.input.slice(position, this.position);
    }

    public getTokenTypeFromTag(tagName: string): TokenType {
        const key = tagName.toLowerCase();
        return Object.prototype.hasOwnProperty.call(tagTokenTypes, key) ? tagTokenTypes[key] : TokenType.TEXT;
    }

    private skipWhitespace(): void {
        while (this.ch === ' ' || this.ch === '\t' || this.ch === '\n' || this.ch === '\r') {
            this.readChar();
        }
    }

    // Reads text up to the next tag, decoding HTML entities and keeping whitespace
    private readTextRun(): string {
        let result = '';

        while (this.ch !== EOF_CHAR && !this.atTagStart()) {
            if (this.ch === '&') {
                result += this.readHTMLEntity();
            } else {
                result += this.ch;
                this.readChar();
            }
        }

        return result;
    }

    // Reads content between HTML tags, decoding HTML entities and trimming whitespace
    public readTextContent(): string {
        return trimSpace(this.readTextRun());
    }

    private readHTMLEntity(): string {
        const position = this.position;
        this.readChar(); // skip '&'

        // A candidate ends at ';'; '<', '&' or whitespace means this '&' is literal.
        // There is no length cap: numeric references may be zero-padded, and
        // every character scanned here is consumed, so the scan stays linear.
        while (this.ch !== ';' && this.ch !== '<' && this.ch !== '&' && !/\s/.test(this.ch) &&
            this.ch !== EOF_CHAR) {
            this.readChar();
        }

        if (this.ch === ';') {
            this.readChar(); // skip ';'
            return this.decodeHTMLEntity(this.input.slice(position, this.position));
        }

        // If no closing ';' found, return the original characters
        return this.input.slice(position, this.position);
    }

    public decodeHTMLEntity(entity: string): string {
        return decodeCharacterReference(entity);
    }
}
