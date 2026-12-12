import { indexHeadings } from './Headings.js';
import { MathNode, SuperscriptNode, SubscriptNode } from './Ast.js';
import { TokenType } from './Token.js';
function escapeHtml(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
export class Renderer {
    constructor(options = {}) {
        this.options = options;
    }
    render(node) {
        const headings = this.options.headingIds || this.options.headingAnchors ? indexHeadings(node) : undefined;
        return new RenderSession(this.options, headings).renderNode(node);
    }
}
class RenderSession {
    constructor(options, headings) {
        this.options = options;
        this.headings = headings;
    }
    renderNode(node, inLinkLabel = false) {
        // The runtime discriminator selects the callback for this node class.
        const override = this.options.renderers?.[node.type];
        if (!override)
            return this.renderDefault(node, inLinkLabel);
        return override({
            node,
            renderChildren: () => this.renderChildren(node),
            renderDefault: () => this.renderDefault(node, inLinkLabel),
        });
    }
    renderDefault(node, inLinkLabel) {
        switch (node.type) {
            case TokenType.TABLE: {
                const [header, ...rows] = node.children;
                if (!header)
                    return '<table></table>\n';
                const body = rows.length ? `<tbody>\n${rows.map(row => this.renderNode(row)).join('')}</tbody>\n` : '';
                return `<table>\n<thead>\n${this.renderNode(header)}</thead>\n${body}</table>\n`;
            }
            case TokenType.TABLE_ROW:
                return `<tr>${this.renderChildren(node)}</tr>\n`;
            case TokenType.TABLE_CELL: {
                const cell = node;
                const tag = cell.header ? 'th' : 'td';
                const align = cell.alignment ? ` align="${cell.alignment}"` : '';
                return `<${tag}${align}>${this.renderChildren(cell)}</${tag}>`;
            }
            case TokenType.PARAGRAPH:
                return `${node.value || ""}`;
            case TokenType.UNORDERED_LIST:
                return `<ul>${this.renderChildren(node)}</ul>\n`;
            case TokenType.LIST_ITEM:
                return `<li>${this.renderChildren(node)}</li>\n`;
            case TokenType.CHECKLIST:
            case TokenType.CHECKLIST_CHECKED: {
                const checked = node.type === TokenType.CHECKLIST_CHECKED ? ' checked' : '';
                // Only the item's own text labels its checkbox.
                let label = '', nested = '';
                for (const child of node.children) {
                    if (child.type === TokenType.ORDERED_LIST || child.type === TokenType.UNORDERED_LIST) {
                        nested += this.renderNode(child);
                    }
                    else {
                        label += this.renderNode(child);
                    }
                }
                return `<li><label><input type="checkbox"${checked}>${label}</label>${nested}</li>\n`;
            }
            case TokenType.BLOCKQUOTE:
                return `<blockquote>${this.renderChildren(node)}</blockquote>\n`;
            case TokenType.HORIZONTAL_RULE:
                return `<hr>\n`;
            case TokenType.TEXT:
                return inLinkLabel ? escapeHtml(node.value) : node.value || "";
            case TokenType.EOF:
                return "";
            case TokenType.ILLEGAL:
                return "";
            case TokenType.INLINE_CODE:
                // Like fenced code, inline code is shown literally.
                return `<code>${escapeHtml(this.renderChildren(node))}</code>`;
            case TokenType.CODE_BLOCK: {
                // Code is shown verbatim: escaped, never parsed as markdown.
                const block = node;
                const cls = block.language ? ` class="language-${escapeHtml(block.language)}"` : '';
                return `<pre><code${cls}>${escapeHtml(block.code)}</code></pre>\n`;
            }
            case TokenType.IMAGE: {
                const { url, alt, title } = node;
                // Relative references and HTTP(S) only. Ignore whitespace and
                // controls when checking a scheme, as URL parsers may strip them.
                const scheme = /^([^/?#]*):/.exec(url.replace(/[\x00-\x20]/g, ''));
                if (!url || (scheme && !/^https?$/i.test(scheme[1])))
                    return escapeHtml(alt);
                const attr = title === undefined ? '' : ` title="${escapeHtml(title)}"`;
                return `<img src="${escapeHtml(url)}" alt="${escapeHtml(alt)}"${attr}>`;
            }
            case TokenType.LINK: {
                const link = node;
                const label = this.renderChildren(link);
                const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(link.url.replace(/[\x00-\x20]/g, ''));
                if (scheme && !/^(https?|mailto)$/i.test(scheme[1]))
                    return label;
                const title = link.title === undefined ? '' : ` title="${escapeHtml(link.title)}"`;
                return `<a href="${escapeHtml(link.url)}"${title}>${label}</a>`;
            }
            case TokenType.LEFT_BRACKET:
                return `<span>[</span>`;
            case TokenType.LEFT_PARENTHESIS:
                return `(${this.renderChildren(node)})`;
            case TokenType.FOOTNOTE_REFERENCE: {
                const { number, occurrence } = node;
                return `<sup id="fnref-${number}-${occurrence}"><a href="#fn-${number}" aria-label="Footnote ${number}">${number}</a></sup>`;
            }
            case TokenType.FOOTNOTE: {
                const { number, references } = node;
                let content = this.renderChildren(node);
                for (let i = 1; i <= references; i++) {
                    content += ` <a href="#fnref-${number}-${i}" aria-label="Back to reference ${number}.${i}">↩</a>`;
                }
                return `<li id="fn-${number}">${content}</li>\n`;
            }
            case TokenType.DOCUMENT: {
                const body = this.renderChildren(node);
                const notes = node.footnotes;
                if (!notes?.length)
                    return body;
                return body + '<section class="footnotes" aria-label="Footnotes">\n<ol>\n' +
                    notes.map(note => this.renderNode(note)).join('') + '</ol>\n</section>\n';
            }
            case TokenType.ITALIC:
                return `<i>${this.renderChildren(node)}</i>`;
            case TokenType.STRIKETHROUGH:
                return `<s>${this.renderChildren(node)}</s>`;
            case TokenType.BOLD:
                return `<b>${this.renderChildren(node)}</b>`;
            case TokenType.HEADER1:
            case TokenType.HEADER2:
            case TokenType.HEADER3:
            case TokenType.HEADER4:
            case TokenType.HEADER5:
            case TokenType.HEADER6: {
                const tag = 'h' + node.type.slice(-1);
                const entry = this.headings?.get(node);
                const id = entry ? ` id="${entry.target}"` : '';
                const anchor = entry && this.options.headingAnchors
                    ? ` <a href="#${entry.target}" aria-label="Permalink to ${escapeHtml(entry.label || entry.target)}">#</a>`
                    : '';
                return `<${tag}${id}>${this.renderChildren(node).trim()}${anchor}</${tag}>\n`;
            }
            case TokenType.ORDERED_LIST: {
                // The list's value is its first marker, e.g. `3.`.
                const start = parseInt(node.value, 10);
                const attr = start === 1 || isNaN(start) ? '' : ` start="${start}"`;
                return `<ol${attr}>${this.renderChildren(node)}</ol>\n`;
            }
            case TokenType.NEWLINE:
                return "<br>\n";
            case TokenType.SPACE:
                return " ";
            case TokenType.TAB:
                return "&emsp;";
            case TokenType.DISPLAY_MATH:
                return `<div class="math-display">${escapeHtml(node.value)}</div>\n`;
            case TokenType.MATH:
                if (node instanceof MathNode && node.text && node.text.trim()) {
                    return `<span class="math">${node.text}</span>`;
                }
                return `<span class="math">${this.renderChildren(node).trim()}</span>`;
            case TokenType.SUPERSCRIPT: {
                const text = node instanceof SuperscriptNode ? node.text : '';
                return `<sup>${text || this.renderChildren(node)}</sup>`;
            }
            case TokenType.SUBSCRIPT: {
                const text = node instanceof SubscriptNode ? node.text : '';
                return `<sub>${text || this.renderChildren(node)}</sub>`;
            }
            default:
                return `<span>${node.value || ""}</span>\n`;
        }
    }
    renderChildren(node) {
        // Plain links store their label as text. Linked images also carry
        // child nodes, whose surrounding text must stay HTML-escaped.
        if (node.type === TokenType.LINK) {
            if (!node.children.length)
                return escapeHtml(node.text);
            return node.children.map(child => this.renderNode(child, true)).join('');
        }
        // Don't join with spaces - let the actual Space nodes handle spacing
        const children = node.children;
        let html = "";
        for (let i = 0; i < children.length; i++) {
            html += this.renderNode(children[i]);
            if (children[i].type !== TokenType.HORIZONTAL_RULE)
                continue;
            // A rule ends its own line, like a heading: the rest of that line,
            // if blank, and the newline closing it are not content. Blank
            // lines after it still render.
            let end = i + 1;
            while (children[end]?.type === TokenType.SPACE || children[end]?.type === TokenType.TAB)
                end++;
            if (children[end]?.type === TokenType.NEWLINE)
                i = end;
        }
        return html;
    }
}
