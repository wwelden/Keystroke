import type { Document, Part } from './model.js';

// Escape syntax before adding delimiters. Leave ordinary periods and hyphens
// alone unless they would introduce a block at the beginning of a line.
function literal(value: string): string {
    return value.replace(/[\\`*_~^$\[\]<>|!#]/g, '\\$&')
        .replace(/^([ \t]*\d{1,9})\.(?= |$)/, '$1\\.')
        .replace(/^([ \t]*)([-+])(?= |$|--)/, '$1\\$2')
        .replace(/(https?):\/\//gi, '$1\\://');
}

function trim(value: string): string {
    return value.replace(/^[ \t]+|[ \t]+$/g, '');
}

function ticks(value: string, minimum: number): string {
    let length = minimum;
    for (const run of value.matchAll(/`+/g)) length = Math.max(length, run[0].length + 1);
    return '`'.repeat(length);
}

function destination(url: string, title?: string): string {
    const target = url.replace(/[\x00-\x20<>\\"]+/g, encodeURIComponent)
        .replace(/\(/g, '%28').replace(/\)/g, '%29');
    if (!title || /[\r\n]/.test(title)) return target;
    const quote = !title.includes('"') ? '"' : !title.includes("'") ? "'" : '';
    return quote ? target + ' ' + quote + title.replace(/\\/g, '\\\\') + quote : target;
}

function list(part: Extract<Part, { kind: 'list' }>): string {
    return part.children.map((item, index) => {
        if (item.kind !== 'item') return write(item);
        const number = part.start + index;
        const marker = part.ordered ? (number >= 0 && number <= 999999999 ? number : index + 1) + '. ' : '- ';
        const indent = ' '.repeat(marker.length);
        // Keystroke list items have one inline line followed by nested lists.
        const content = item.children.map(child => {
            if (child.kind === 'list') return '\n' + list(child);
            const value = write(child).replace(/[ \t]*\n/g, ' ');
            return child.kind === 'paragraph' ? value + ' ' : value;
        }).join('');
        return marker + trim(content.replace(/\n+$/, '')).replace(/\n/g, '\n' + indent);
    }).join('\n');
}

function write(part: Part, label = false): string {
    const children = () => 'children' in part ? part.children.map(child => write(child, label)).join('') : '';
    const mark = (delimiter: string) => {
        const value = children();
        const inner = trim(value);
        if (label || !inner) return value;
        return (value.startsWith(' ') ? ' ' : '') + delimiter + inner + delimiter + (value.endsWith(' ') ? ' ' : '');
    };
    switch (part.kind) {
        case 'text': return literal(part.value);
        case 'paragraph': return trim(children());
        case 'heading': return '#'.repeat(part.level) + ' ' + trim(children());
        case 'strong': return mark('**');
        case 'emphasis': return mark('*');
        case 'strike': return mark('~~');
        case 'superscript': return mark('^');
        case 'subscript': return mark('~');
        case 'break': return label ? ' ' : part.hard ? '  \n' : '\n';
        case 'link': case 'image': {
            const image = part.kind === 'image';
            const content = image ? literal(part.alt.replace(/[\r\n]+/g, ' ')) : part.children.map(child => write(child, true)).join('');
            const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(part.url.replace(/[\x00-\x20]/g, ''));
            if (!part.url || (scheme && !/^https?$/i.test(scheme[1]) && (image || !/^mailto$/i.test(scheme[1])))) {
                return content;
            }
            return (image ? '!' : '') + '[' + content + '](' + destination(part.url, part.title) + ')';
        }
        case 'code': {
            if (label) return literal(part.value);
            const value = part.value.replace(/\r\n?|\n/g, ' ');
            if (!value) return '';
            const fence = ticks(value, 1);
            const pad = /^`|`$/.test(value) ? ' ' : '';
            return fence + pad + value + pad + fence;
        }
        case 'codeBlock': {
            const fence = ticks(part.value, 3);
            const language = part.language?.replace(/[`\s]/g, '') ?? '';
            return fence + language + '\n' + part.value + (part.value.endsWith('\n') ? '' : '\n') + fence;
        }
        case 'list': return list(part);
        case 'quote': return part.children.map(child => write(child) + (child.kind === 'paragraph' ? '\n' : ''))
            .join('').replace(/\n$/, '').replace(/^/gm, '> ');
        case 'rule': return '---';
        case 'table': return part.children.map(child => write(child)).join('\n\n');
        case 'row': return part.children.map(child => write(child)).join(' \\| ');
        case 'math': return '$' + part.value + '$';
        case 'displayMath': return '$$\n' + part.value.trim() + '\n$$';
        case 'item': case 'cell': case 'underline': case 'unsupported': return children();
    }
}

export function toMarkdown(document: Document): string {
    return document.children.map(part => write(part)).filter(Boolean).join('\n\n');
}
