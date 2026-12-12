export const text = (value) => ({ kind: 'text', value });
// Parsers split words and whitespace at different boundaries.
export function compact(parts) {
    const result = [];
    for (const part of parts) {
        const last = result[result.length - 1];
        if (part.kind === 'text' && !part.value)
            continue;
        if (part.kind === 'text' && last?.kind === 'text') {
            result[result.length - 1] = text(last.value + part.value);
        }
        else
            result.push(part);
    }
    return result;
}
// HTML fragments and LaTeX documents may have loose inline runs at the root.
export function document(parts) {
    const children = [];
    let run = [];
    function flush() {
        if (run.some(node => node.kind !== 'text' || node.value.trim())) {
            children.push({ kind: 'paragraph', children: run });
        }
        run = [];
    }
    for (const part of compact(parts)) {
        switch (part.kind) {
            case 'paragraph':
            case 'heading':
            case 'list':
            case 'codeBlock':
            case 'table':
            case 'displayMath':
            case 'quote':
            case 'rule':
                flush();
                children.push(part);
                break;
            default: run.push(part);
        }
    }
    flush();
    return { kind: 'document', children };
}
