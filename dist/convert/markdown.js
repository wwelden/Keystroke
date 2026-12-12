import * as M from '../Ast.js';
import { TokenType as T } from '../Token.js';
import { compact, document, text } from './model.js';
export function fromMarkdown(root) {
    return document(root.children.map(adapt));
}
function adapt(node) {
    const children = () => compact(node.children.map(adapt));
    if (node instanceof M.HeaderNode) {
        const content = children();
        const first = content[0];
        if (first?.kind === 'text')
            first.value = first.value.trimStart();
        const last = content[content.length - 1];
        if (last?.kind === 'text')
            last.value = last.value.trimEnd();
        return { kind: 'heading', level: node.level, children: compact(content) };
    }
    if (node instanceof M.LinkNode) {
        return { kind: 'link', url: node.url, title: node.title,
            children: node.children.length ? children() : [text(node.text)] };
    }
    if (node instanceof M.ImageNode)
        return { kind: 'image', url: node.url, alt: node.alt, title: node.title };
    if (node instanceof M.ListNode) {
        return { kind: 'list', ordered: node.ordered, start: node.ordered ? parseInt(node.value, 10) : 1, children: children() };
    }
    if (node instanceof M.CodeBlockNode)
        return { kind: 'codeBlock', value: node.code, language: node.language };
    if (node instanceof M.TableCellNode)
        return { kind: 'cell', header: node.header, children: children() };
    if (node instanceof M.NewlineNode)
        return { kind: 'break', hard: node.kind === 'hard' };
    if (node instanceof M.SuperscriptNode || node instanceof M.SubscriptNode) {
        return { kind: node instanceof M.SuperscriptNode ? 'superscript' : 'subscript', children: [text(node.text)] };
    }
    if (node instanceof M.MathNode) {
        const value = node.text || node.children.map(child => {
            if (child instanceof M.SuperscriptNode || child instanceof M.SubscriptNode) {
                const marker = child instanceof M.SuperscriptNode ? '^' : '_';
                return marker + (child.text.length > 1 ? '{' + child.text + '}' : child.text);
            }
            return child.value;
        }).join('');
        return { kind: 'math', value };
    }
    switch (node.type) {
        case T.PARAGRAPH: return { kind: 'paragraph', children: children() };
        case T.TEXT:
        case T.SPACE:
        case T.TAB: return text(node.value);
        case T.INLINE_CODE: return { kind: 'code', value: node.children.map(child => child.value).join('') };
        case T.DISPLAY_MATH: return { kind: 'displayMath', value: node.value };
        case T.BOLD: return { kind: 'strong', children: children() };
        case T.ITALIC: return { kind: 'emphasis', children: children() };
        case T.STRIKETHROUGH: return { kind: 'strike', children: children() };
        case T.BLOCKQUOTE: return { kind: 'quote', children: children() };
        case T.HORIZONTAL_RULE: return { kind: 'rule' };
        case T.LIST_ITEM: return { kind: 'item', children: children() };
        case T.CHECKLIST:
        case T.CHECKLIST_CHECKED:
            return { kind: 'item', checked: node.type === T.CHECKLIST_CHECKED, children: children() };
        case T.TABLE: return { kind: 'table', children: children() };
        case T.TABLE_ROW: return { kind: 'row', children: children() };
        case T.FOOTNOTE_REFERENCE: return text('[^' + node.value + ']');
        default: return { kind: 'unsupported', name: node.type, children: node.children.length ? children() : [text(node.value)] };
    }
}
