import type { Document, Part } from './model.js';

const escapes: Record<string, string> = {
    '\\': '\\textbackslash{}', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}',
    '<': '\\textless{}', '>': '\\textgreater{}', '|': '\\textbar{}',
};

function prose(value: string): string {
    return value.replace(/[\\{}$&%#^_~<>|]/g, ch => escapes[ch] ?? '\\' + ch);
}

function link(url: string, label: string): string {
    const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url.replace(/[\x00-\x20]/g, ''));
    if (!url || (scheme && !/^(https?|mailto)$/i.test(scheme[1]))) return label;
    // Preserve URI punctuation. Encode characters which can change TeX grouping.
    const target = url.replace(/[\x00-\x20\\{}^~]/g, ch => '%' + ch.charCodeAt(0).toString(16).padStart(2, '0'))
        .replace(/[%#&_\$]/g, '\\$&');
    return `\\href{${target}}{${label}}`;
}

const headings = ['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph', 'subparagraph'];
const counters = ['enumi', 'enumii', 'enumiii', 'enumiv'];

function render(part: Part, depth = 0, orderedDepth = 0): string {
    const children = () => 'children' in part
        ? part.children.map(child => render(child, depth, orderedDepth)).join('') : '';
    switch (part.kind) {
        case 'text': return prose(part.value);
        case 'paragraph': return children() + '\n\n';
        case 'heading': return `\\${headings[part.level - 1]}{${children()}}\n`;
        case 'break': return part.hard ? '\\\\\n' : '\n';
        case 'strong': return `\\textbf{${children()}}`;
        case 'emphasis': return `\\emph{${children()}}`;
        case 'superscript': return `\\textsuperscript{${children()}}`;
        case 'subscript': return `\\textsubscript{${children()}}`;
        case 'underline': return `\\underline{${children()}}`;
        case 'link': return link(part.url, children());
        case 'image': return prose(part.alt);
        case 'code': return `\\texttt{${prose(part.value)}}`;
        case 'codeBlock': {
            // A literal terminator in the listing must not close its environment.
            if (part.value.includes('\\end{verbatim}')) {
                const lines = part.value.replace(/\n$/, '').split('\n');
                return lines.map(line => `\\noindent\\texttt{${prose(line).replace(/ /g, '\\ ')}}\\par\n`).join('');
            }
            return '\\begin{verbatim}\n' + part.value + (part.value.endsWith('\n') ? '' : '\n') + '\\end{verbatim}\n';
        }
        case 'math': return `\\(${part.value}\\)`;
        case 'displayMath': return `\\[\n${part.value.trim()}\n\\]\n`;
        case 'quote': return `\\begin{quote}\n${children()}\n\\end{quote}\n`;
        case 'rule': return '\\par\\hrule\\par\n';
        case 'list': {
            const env = part.ordered ? 'enumerate' : 'itemize';
            // Standard LaTeX has four numbered levels and six total list levels.
            if (depth >= 6 || (part.ordered ? orderedDepth : depth - orderedDepth) >= 4) {
                return '\n' + part.children.map(item => item.kind === 'item'
                    ? item.children.map(child => render(child, depth, orderedDepth)).join('') : '').join('\n') + '\n';
            }
            const start = part.ordered && part.start !== 1 && (orderedDepth === 0 || (part.start >= 1 && part.start <= 26))
                ? `\\setcounter{${counters[orderedDepth]}}{${part.start - 1}}\n` : '';
            const items = part.children.map(item => render(item, depth + 1, orderedDepth + Number(part.ordered))).join('');
            return `\\begin{${env}}\n${start}${items}\\end{${env}}\n`;
        }
        case 'item': {
            const mark = part.checked === undefined ? '' : part.checked ? '[x]' : '[ ]';
            // An initial bracket would otherwise become an optional item label.
            return `\\item{} ${mark}${children()}\n`;
        }
        case 'row': return part.children.map(cell => render(cell)).join(' \\textbar{} ') + '\\par\n';
        case 'table': case 'cell': case 'strike': case 'unsupported': return children();
    }
}

/** Math is trusted TeX. All ordinary text is escaped at the output boundary. */
export function toLatex(document: Document, bodyOnly = false): string {
    const body = document.children.map(part => render(part)).join('').trimEnd();
    if (bodyOnly) return body;
    return `\\documentclass{article}
\\usepackage{amsmath}
\\usepackage{hyperref}
\\begin{document}
${body}
\\end{document}
`;
}
