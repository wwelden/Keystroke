import * as L from '../latex/Ast.js';
import { TokenType as T } from '../latex/Token.js';
import { compact, document, text, type Document, type Part } from './model.js';

export function fromLatex(root: L.DocumentNode, target?: 'markdown'): Document {
    const body = root.children.find(node => node instanceof L.EnvironmentNode && node.environment === 'document');
    const content = parts(body instanceof L.EnvironmentNode ? body.children : root.children);
    return document(target === 'markdown' ? flattenEnvironments(content) : content);
}

// Keep block boundaries when dropping unrecognized environment wrappers.
function flattenEnvironments(content: Part[]): Part[] {
    return content.flatMap(part => part.kind === 'unsupported'
        ? document(flattenEnvironments(part.children)).children : [part]);
}

function parts(nodes: L.Node[]): Part[] {
    const result: Part[] = [];
    for (const node of nodes) {
        if (node instanceof L.CommentNode) continue;
        if (node instanceof L.EnvironmentNode && node.environment === 'document') {
            for (const child of parts(node.children)) result.push(child);
        } else result.push(adapt(node));
    }
    return compact(result);
}

function adapt(node: L.Node): Part {
    if (!(node instanceof L.LaTeXNode)) return text(node.toString());
    const children = () => node.children.length ? parts(node.children) : compact([text(node.content)]);
    if (node instanceof L.SectionNode) return { kind: 'heading', level: node.level, children: children() };
    if (node instanceof L.ParagraphNode) return { kind: 'paragraph', children: children() };
    if (node instanceof L.TableRowNode) return { kind: 'row', children: children() };
    if (node instanceof L.TableCellNode) return { kind: 'cell', header: node.isHeader, children: children() };
    if (node instanceof L.CommandNode && node.type === T.HREF) {
        return { kind: 'link', url: node.options, children: children() };
    }
    if (node instanceof L.EnvironmentNode) {
        switch (node.environment) {
            case 'quote': return { kind: 'quote', children: children() };
            case 'itemize': case 'enumerate':
                return { kind: 'list', ordered: node.environment === 'enumerate', start: node.start ?? 1, children: children() };
            case 'tabular': return { kind: 'table', children: children() };
            case 'lstlisting': case 'verbatim':
                return { kind: 'codeBlock', value: node.children.map(child => child.tokenLiteral()).join('') };
            default: return { kind: 'unsupported', name: node.environment, children: children() };
        }
    }
    switch (node.type) {
        case T.TEXT: return text(node.content);
        case T.TEXTBF: return { kind: 'strong', children: children() };
        case T.TEXTIT: return { kind: 'emphasis', children: children() };
        case T.UNDERLINE: return { kind: 'underline', children: children() };
        case T.SOUT: return { kind: 'strike', children: children() };
        case T.TEXTSUPERSCRIPT: return { kind: 'superscript', children: children() };
        case T.TEXTSUBSCRIPT: return { kind: 'subscript', children: children() };
        case T.TEXTTT: return { kind: 'code', value: node.content };
        case T.LINEBREAK: return { kind: 'break', hard: true };
        case T.HRULE: return { kind: 'rule' };
        case T.MATH_INLINE: return { kind: 'math', value: node.content };
        case T.MATH_DISPLAY: return { kind: 'displayMath', value: node.content };
        case T.ITEM: return { kind: 'item', children: children() };
        default: return { kind: 'unsupported', name: node.type, children: children() };
    }
}
