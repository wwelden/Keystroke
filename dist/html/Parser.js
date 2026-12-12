import { decodeHTMLEntities } from "./Lexer.js";
import { TokenType, newToken } from "./Token.js";
import { HTMLNode, DocumentNode, HeaderNode, ParagraphNode, FormattingNode, ListNode, ListItemNode, LinkNode, CodeNode, PreNode, BlockquoteNode, TableNode, TableRowNode, TableCellNode, BreakNode, HorizontalRuleNode, TextNode, } from "./Ast.js";
// HTML collapses runs of these into one space (U+00A0 &nbsp; is not one of them)
const HTML_WHITESPACE = /[ \t\n\r\f]+/g;
function isWhitespaceTextNode(node) {
    return node instanceof TextNode && node.text.replace(HTML_WHITESPACE, "") === "";
}
export class Parser {
    // Markdown import also needs images, block containers and spaces between
    // loose inline elements. Keep the original LaTeX parser defaults.
    constructor(lexer, target = 'latex') {
        this.target = target;
        this.preDepth = 0; // > 0 while inside <pre>, where whitespace is kept
        this.openElements = []; // types of the elements being parsed, outermost first
        this.lexer = lexer;
        this.errors = [];
        this.curToken = newToken(TokenType.ILLEGAL, '');
        this.peekToken = newToken(TokenType.ILLEGAL, '');
        // Read two tokens, so curToken and peekToken are both set
        this.nextToken();
        this.nextToken();
    }
    nextToken() {
        this.curToken = this.peekToken;
        this.peekToken = this.lexer.nextToken();
    }
    getErrors() {
        return this.errors;
    }
    peekError(t) {
        const msg = `expected next token to be ${t}, got ${this.peekToken.type} instead`;
        this.errors.push(msg);
    }
    // Every parse* method starts on its element's first token and returns with
    // curToken on the token after the element (its closing tag included), so
    // callers never advance past a node themselves.
    parseDocument() {
        const children = [];
        while (!this.curTokenIs(TokenType.EOF)) {
            // Stray closing tags, transparent tags and inter-block whitespace carry no content
            if (this.isClosingTag() || this.isTransparentTag() || (this.target === "latex" && this.isWhitespaceText())) {
                this.nextToken();
                continue;
            }
            const node = this.parseElement();
            if (node !== null) {
                children.push(node);
            }
        }
        return new DocumentNode(children);
    }
    parseElement() {
        switch (this.curToken.type) {
            case TokenType.H1:
            case TokenType.H2:
            case TokenType.H3:
            case TokenType.H4:
            case TokenType.H5:
            case TokenType.H6:
                return this.parseHeader();
            case TokenType.IMG: {
                const attributes = this.extractAttributes("src", "alt", "title");
                this.nextToken();
                return new HTMLNode({ type: TokenType.IMG, tagName: "img", attributes });
            }
            case TokenType.DIV:
                return new HTMLNode({ type: TokenType.DIV, tagName: "div", children: this.parseEnclosedContent() });
            case TokenType.P:
                return this.parseParagraph();
            case TokenType.B:
            case TokenType.STRONG:
                return this.parseFormatting("strong");
            case TokenType.I:
            case TokenType.EM:
                return this.parseFormatting("em");
            case TokenType.U:
                return this.parseFormatting("u");
            case TokenType.S:
                return this.parseFormatting("s");
            case TokenType.SUP:
                return this.parseFormatting("sup");
            case TokenType.SUB:
                return this.parseFormatting("sub");
            case TokenType.UL:
                return this.parseList(false);
            case TokenType.OL:
                return this.parseList(true);
            case TokenType.A:
                return this.parseLink();
            case TokenType.CODE:
                return this.parseCode();
            case TokenType.PRE:
                return this.parsePreformattedText();
            case TokenType.BLOCKQUOTE:
                return this.parseBlockquote();
            case TokenType.TABLE:
                return this.parseTable();
            case TokenType.BR:
                return this.parseBreak();
            case TokenType.HR:
                return this.parseHorizontalRule();
            default:
                return this.parseText();
        }
    }
    // Skips the opening tag, collects children until a closing tag, then skips
    // the closing tag if it matches. A mismatched closing tag is left for an
    // enclosing element to close.
    parseEnclosedContent() {
        const type = this.openElement();
        const content = this.parseContent();
        this.closeElement(type);
        return content;
    }
    parseHeader() {
        const level = this.getHeaderLevel(this.curToken.type);
        const header = new HeaderNode(level, "", {});
        header.children = this.parseEnclosedContent();
        return header;
    }
    parseParagraph() {
        const paragraph = new ParagraphNode("", {});
        paragraph.children = this.parseEnclosedContent();
        return paragraph;
    }
    parseFormatting(formatType) {
        const formatting = new FormattingNode(formatType, "", {});
        formatting.children = this.parseEnclosedContent();
        return formatting;
    }
    parseList(ordered) {
        const list = new ListNode(ordered, ordered ? this.extractAttributes("start", "reversed") : {});
        const type = this.openElement();
        while (!this.curTokenIs(TokenType.EOF) && !this.atClosingTag()) {
            if (this.curTokenIs(TokenType.LI)) {
                const item = this.parseListItem();
                list.children.push(item);
                list.items.push(item);
            }
            else if (this.isWhitespaceText() || this.isTransparentTag() || this.isClosingTag()) {
                this.nextToken();
            }
            else {
                // Content outside an <li> (invalid HTML) joins the previous item,
                // or a new one, so it is kept and the list stays valid LaTeX
                const node = this.parseElement();
                if (node !== null) {
                    let item = list.items[list.items.length - 1];
                    if (item === undefined) {
                        item = new ListItemNode("", {});
                        item.implied = true;
                        list.children.push(item);
                        list.items.push(item);
                    }
                    item.children.push(node);
                }
            }
        }
        this.closeElement(type);
        return list;
    }
    parseListItem() {
        const listItem = new ListItemNode("", this.extractAttributes("value"));
        listItem.children = this.parseEnclosedContent();
        return listItem;
    }
    parseLink() {
        const href = this.extractAttribute("href");
        const link = new LinkNode(href, "", this.target === "markdown" ? this.extractAttributes("title") : {});
        link.children = this.parseEnclosedContent();
        return link;
    }
    parseCode() {
        const code = new CodeNode("", this.extractLanguageFromClass(), {});
        code.children = this.parseEnclosedContent();
        return code;
    }
    parsePreformattedText() {
        // Extract language from class attribute if present
        const language = this.extractLanguageFromClass();
        const pre = new PreNode("", language, {});
        this.preDepth++;
        try {
            pre.children = this.parseEnclosedContent();
        }
        finally {
            this.preDepth--;
        }
        // <pre><code class="language-go">: with no language of its own, the
        // block takes the one on the <code> that is all of its content
        if (pre.language === "") {
            const content = pre.children.filter(child => !isWhitespaceTextNode(child));
            if (content.length === 1 && content[0] instanceof CodeNode) {
                pre.language = content[0].language;
            }
        }
        return pre;
    }
    parseBlockquote() {
        const blockquote = new BlockquoteNode("", {});
        blockquote.children = this.parseEnclosedContent();
        return blockquote;
    }
    parseTable() {
        const table = new TableNode({});
        const type = this.openElement();
        // Parse table rows; <thead>/<tbody> are transparent
        while (!this.curTokenIs(TokenType.EOF) && !this.atClosingTag()) {
            if (this.curTokenIs(TokenType.TR)) {
                const row = this.parseTableRow();
                table.children.push(row);
                table.rows.push(row);
            }
            else if (this.isWhitespaceText() || this.isTransparentTag() || this.isClosingTag()) {
                this.nextToken();
            }
            else {
                const node = this.parseElement();
                if (node !== null) {
                    table.children.push(node);
                }
            }
        }
        this.closeElement(type);
        return table;
    }
    parseTableRow() {
        const row = new TableRowNode({});
        const type = this.openElement();
        while (!this.curTokenIs(TokenType.EOF) && !this.atClosingTag()) {
            if (this.curTokenIs(TokenType.TD) || this.curTokenIs(TokenType.TH)) {
                const cell = this.parseTableCell();
                row.children.push(cell);
                row.cells.push(cell);
            }
            else if (this.isWhitespaceText() || this.isTransparentTag() || this.isClosingTag()) {
                this.nextToken();
            }
            else {
                const node = this.parseElement();
                if (node !== null) {
                    row.children.push(node);
                }
            }
        }
        this.closeElement(type);
        return row;
    }
    parseTableCell() {
        const isHeader = this.curToken.type === TokenType.TH;
        const cell = new TableCellNode("", isHeader, {});
        cell.children = this.parseEnclosedContent();
        return cell;
    }
    parseBreak() {
        this.nextToken();
        return new BreakNode();
    }
    parseHorizontalRule() {
        this.nextToken();
        return new HorizontalRuleNode({});
    }
    // Text becomes a TextNode (whitespace collapsed outside <pre>); any other
    // token reaching here (e.g. a stray <li>) is skipped.
    parseText() {
        const tok = this.curToken;
        this.nextToken();
        if (tok.type !== TokenType.TEXT) {
            return null;
        }
        const verbatim = this.preDepth > 0 || (this.target === "markdown" && this.openElements.includes(TokenType.CODE));
        const text = verbatim ? tok.literal : tok.literal.replace(HTML_WHITESPACE, " ");
        return text === "" ? null : new TextNode(text);
    }
    parseContent() {
        const content = [];
        while (!this.curTokenIs(TokenType.EOF) && !this.atClosingTag()) {
            if (this.isTransparentTag() || this.isClosingTag()) {
                this.nextToken();
                continue;
            }
            const node = this.parseElement();
            if (node !== null) {
                content.push(node);
            }
        }
        return content;
    }
    getHeaderLevel(tokenType) {
        switch (tokenType) {
            case TokenType.H1: return 1;
            case TokenType.H2: return 2;
            case TokenType.H3: return 3;
            case TokenType.H4: return 4;
            case TokenType.H5: return 5;
            case TokenType.H6: return 6;
            default: return 1;
        }
    }
    // Those of the named attributes the current tag has; one without a value is ""
    extractAttributes(...names) {
        const attributes = {};
        for (const name of names) {
            const value = this.findAttribute(name);
            if (value !== undefined) {
                attributes[name] = value;
            }
        }
        return attributes;
    }
    extractAttribute(attrName) {
        return this.findAttribute(attrName) ?? "";
    }
    findAttribute(attrName) {
        // Scan the raw tag literal attribute by attribute, supporting
        // name="value", name='value', name=value and bare name forms.
        // Names are matched whole and case-insensitively; the first
        // occurrence wins, as in HTML.
        const literal = this.curToken.literal;
        const target = attrName.toLowerCase();
        const isSpace = (c) => c === ' ' || c === '\t' || c === '\n' || c === '\r' || c === '\f';
        const len = literal.length;
        // Skip '<' and the tag name
        let i = literal.startsWith('<') ? 1 : 0;
        while (i < len && !isSpace(literal[i]) && literal[i] !== '/' && literal[i] !== '>') {
            i++;
        }
        while (i < len) {
            while (i < len && (isSpace(literal[i]) || literal[i] === '/')) {
                i++;
            }
            if (i >= len || literal[i] === '>') {
                break;
            }
            const nameStart = i;
            // The first character may be '='; per HTML it is then part of the name
            i++;
            while (i < len && !isSpace(literal[i]) && literal[i] !== '/' && literal[i] !== '>' && literal[i] !== '=') {
                i++;
            }
            const name = literal.slice(nameStart, i).toLowerCase();
            while (i < len && isSpace(literal[i])) {
                i++;
            }
            let value = "";
            if (literal[i] === '=') {
                i++;
                while (i < len && isSpace(literal[i])) {
                    i++;
                }
                const quote = literal[i];
                if (quote === '"' || quote === "'") {
                    const end = literal.indexOf(quote, i + 1);
                    // Unterminated quote: take the rest, minus the tag's closing '>'
                    const stop = end !== -1 ? end : (literal.endsWith('>') ? len - 1 : len);
                    value = literal.slice(i + 1, stop);
                    i = stop + 1;
                }
                else {
                    const valueStart = i;
                    while (i < len && !isSpace(literal[i]) && literal[i] !== '>') {
                        i++;
                    }
                    value = literal.slice(valueStart, i);
                }
            }
            if (name === target) {
                return decodeHTMLEntities(value);
            }
        }
        return undefined;
    }
    extractLanguageFromClass() {
        // Extract language from class attribute like class="language-go".
        // The attribute is a whitespace-separated class list, so take the
        // first non-empty language-* class wherever it appears.
        const prefix = "language-";
        for (const cls of this.extractAttribute("class").split(HTML_WHITESPACE)) {
            if (cls.startsWith(prefix) && cls.length > prefix.length) {
                return cls.slice(prefix.length);
            }
        }
        return "";
    }
    // Text is never a tag, even when it decodes to "</..." (e.g. &lt;/p&gt;)
    isClosingTag() {
        return !this.curTokenIs(TokenType.TEXT) && this.curToken.literal.startsWith("</");
    }
    // A closing tag for an element being parsed. It ends the current element
    // (closing any unclosed ones inside it); a stray closing tag is skipped.
    // An <li> opening tag also ends an open item, since its end tag is optional;
    // so do <td>/<th> for an open cell and <tr> for an open cell and row.
    atClosingTag() {
        if (!this.isClosingTag()) {
            switch (this.curToken.type) {
                case TokenType.LI:
                    return this.inOpenListItem();
                case TokenType.TD:
                case TokenType.TH:
                    return this.inOpenTablePart(false);
                case TokenType.TR:
                    return this.inOpenTablePart(true);
            }
        }
        return this.isClosingTag() && !this.isTransparentTag() && this.openElements.includes(this.curToken.type);
    }
    // Whether a <td>/<th> start tag here implicitly closes an open cell, or a
    // <tr> start tag (`orRow`) an open cell or row, as in HTML: through anything
    // open inside the cell, but only within the innermost open table.
    inOpenTablePart(orRow) {
        for (let i = this.openElements.length - 1; i >= 0; i--) {
            switch (this.openElements[i]) {
                case TokenType.TD:
                case TokenType.TH:
                    return true;
                case TokenType.TR:
                    return orRow;
                case TokenType.TABLE:
                    return false;
            }
        }
        return false;
    }
    // Whether an <li> start tag here implicitly closes an open <li>, as in HTML:
    // only through formatting elements, not past a list, table or other block.
    inOpenListItem() {
        for (let i = this.openElements.length - 1; i >= 0; i--) {
            switch (this.openElements[i]) {
                case TokenType.LI:
                    return true;
                case TokenType.P:
                case TokenType.B:
                case TokenType.STRONG:
                case TokenType.I:
                case TokenType.EM:
                case TokenType.U:
                case TokenType.S:
                case TokenType.SUP:
                case TokenType.SUB:
                case TokenType.A:
                case TokenType.CODE:
                    continue;
                default:
                    return false;
            }
        }
        return false;
    }
    // Records the current opening tag as open and skips it
    openElement() {
        const type = this.curToken.type;
        this.openElements.push(type);
        this.nextToken();
        return type;
    }
    // Skips the element's closing tag if it is next; a closing tag for an outer
    // element is left for that element to consume.
    closeElement(type) {
        this.openElements.pop();
        if (this.curTokenIs(type) && this.isClosingTag()) {
            this.nextToken();
        }
    }
    // Tags with no LaTeX mapping: the tag itself is dropped, its content kept
    isTransparentTag() {
        switch (this.curToken.type) {
            case TokenType.DIV:
            case TokenType.IMG:
                return this.target === "latex";
            case TokenType.SPAN:
            case TokenType.THEAD:
            case TokenType.TBODY:
            case TokenType.TAG_OPEN:
            case TokenType.TAG_CLOSE:
                return true;
            default:
                return false;
        }
    }
    isWhitespaceText() {
        return this.curTokenIs(TokenType.TEXT) && this.curToken.literal.replace(HTML_WHITESPACE, "") === "";
    }
    curTokenIs(t) {
        return this.curToken.type === t;
    }
    peekTokenIs(t) {
        return this.peekToken.type === t;
    }
    expectPeek(t) {
        if (this.peekTokenIs(t)) {
            this.nextToken();
            return true;
        }
        this.peekError(t);
        return false;
    }
}
