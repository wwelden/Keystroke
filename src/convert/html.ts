import * as H from '../html/Ast.js';
import { parseInteger } from '../html/strings.js';
import { TokenType as T } from '../html/Token.js';
import { compact, document, text, type Document, type Part } from './model.js';

export function fromHtml(root: H.DocumentNode): Document {
    return document(flow(root.children));
}

function flow(nodes: H.Node[]): Part[] {
    return nodes.flatMap(node => node instanceof H.HTMLNode && node.type === T.DIV
        ? document(flow(node.children)).children : [adapt(node)]);
}

function literal(node: H.Node): string {
    if (node instanceof H.BreakNode) return '\n';
    if (!(node instanceof H.HTMLNode)) return node.toString();
    return node.children.length ? node.children.map(literal).join('') : node.content;
}

function adapt(node: H.Node): Part {
    if (!(node instanceof H.HTMLNode)) return text(node.toString());
    const children = () => compact(node.children.length ? node.children.map(adapt) : [text(node.content)]);
    if (node instanceof H.HeaderNode) return { kind: 'heading', level: node.level, children: children() };
    if (node instanceof H.LinkNode) return { kind: 'link', url: node.url, title: node.attributes.title, children: children() };
    if (node instanceof H.ListNode) {
        const start = parseInteger(node.attributes.start) ?? 1;
        return { kind: 'list', ordered: node.ordered, children: children(),
            start: node.ordered && Number.isSafeInteger(start) ? start : 1 };
    }
    if (node instanceof H.PreNode) return { kind: 'codeBlock', value: literal(node), language: node.language || undefined };
    if (node instanceof H.TableCellNode) return { kind: 'cell', header: node.isHeader, children: children() };
    switch (node.type) {
        case T.IMG: return { kind: 'image', url: node.attributes.src ?? '', alt: node.attributes.alt ?? '', title: node.attributes.title };
        case T.TEXT: return text(node.content);
        case T.P: return { kind: 'paragraph', children: children() };
        case T.B: case T.STRONG: return { kind: 'strong', children: children() };
        case T.I: case T.EM: return { kind: 'emphasis', children: children() };
        case T.S: return { kind: 'strike', children: children() };
        case T.U: return { kind: 'underline', children: children() };
        case T.SUP: return { kind: 'superscript', children: children() };
        case T.SUB: return { kind: 'subscript', children: children() };
        case T.BR: return { kind: 'break', hard: true };
        case T.HR: return { kind: 'rule' };
        case T.BLOCKQUOTE: return { kind: 'quote', children: children() };
        case T.CODE: return { kind: 'code', value: literal(node) };
        case T.LI: return { kind: 'item', children: children() };
        case T.TABLE: return { kind: 'table', children: children() };
        case T.TR: return { kind: 'row', children: children() };
        default: return { kind: 'unsupported', name: node.tagName, children: children() };
    }
}
