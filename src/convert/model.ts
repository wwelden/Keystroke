// Internal conversion tree. Values are data, never pre-escaped output.
export interface Document {
    kind: 'document';
    children: Part[];
}

export type Part =
    | { kind: 'text' | 'code' | 'math' | 'displayMath'; value: string }
    | { kind: 'codeBlock'; value: string; language?: string }
    | { kind: 'break'; hard: boolean }
    | { kind: 'rule' }
    | { kind: 'heading'; level: number; children: Part[] }
    | { kind: 'paragraph' | 'quote' | 'table' | 'row' | 'strong' | 'emphasis' |
              'strike' | 'underline' | 'superscript' | 'subscript'; children: Part[] }
    | { kind: 'link'; url: string; children: Part[]; title?: string }
    | { kind: 'image'; url: string; alt: string; title?: string }
    | { kind: 'list'; ordered: boolean; start: number; children: Part[] }
    | { kind: 'item'; checked?: boolean; children: Part[] }
    | { kind: 'cell'; header: boolean; children: Part[] }
    | { kind: 'unsupported'; name: string; children: Part[] };

export const text = (value: string): Part => ({ kind: 'text', value });

// Parsers split words and whitespace at different boundaries.
export function compact(parts: Part[]): Part[] {
    const result: Part[] = [];
    for (const part of parts) {
        const last = result[result.length - 1];
        if (part.kind === 'text' && !part.value) continue;
        if (part.kind === 'text' && last?.kind === 'text') {
            result[result.length - 1] = text(last.value + part.value);
        } else result.push(part);
    }
    return result;
}

// HTML fragments and LaTeX documents may have loose inline runs at the root.
export function document(parts: Part[]): Document {
    const children: Part[] = [];
    let run: Part[] = [];
    function flush() {
        if (run.some(node => node.kind !== 'text' || node.value.trim())) {
            children.push({ kind: 'paragraph', children: run });
        }
        run = [];
    }
    for (const part of compact(parts)) {
        switch (part.kind) {
            case 'paragraph': case 'heading': case 'list': case 'codeBlock':
            case 'table': case 'displayMath': case 'quote': case 'rule':
                flush();
                children.push(part);
                break;
            default: run.push(part);
        }
    }
    flush();
    return { kind: 'document', children };
}
