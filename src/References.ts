import { FootnoteNode, FootnoteReferenceNode } from './Ast.js';
import { Lexer } from './Lexer.js';

export interface Destination {
    url: string;
    title?: string;
}

export function normalizeLabel(label: string): string {
    return label.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function destination(source: string): Destination | undefined {
    const match = /^(?:<([^<>]*)>|([^<\s]\S*))(?:[ \t]+(?:"([^"]*)"|'([^']*)'|\(([^()]*)\)))?$/.exec(source.trim());
    if (!match) return;
    return { url: match[1] ?? match[2], title: match[3] ?? match[4] ?? match[5] };
}

interface NoteDefinition {
    line: number;
    last: number;
    prefix: number;
    node?: FootnoteNode;
}

export class References {
    private readonly notes = new Map<string, NoteDefinition>();
    readonly used: NoteDefinition[] = [];

    cite(label: string): FootnoteReferenceNode | undefined {
        const key = normalizeLabel(label);
        const note = this.notes.get(key);
        if (!note) return;
        if (!note.node) {
            note.node = new FootnoteNode(key, this.used.length + 1);
            this.used.push(note);
        }
        return new FootnoteReferenceNode(key, note.node.number, ++note.node.references);
    }

    readonly lines = new Set<number>();
    readonly links = new Map<string, Destination>();

    collect(lexer: Lexer): void {
        for (const { line, text } of lexer.definitionCandidates()) {
            const match = /^ {0,3}\[([^\[\]]+)\]:[ \t]*(.*)$/.exec(text);
            if (!match) continue;
            if (match[1].startsWith('^')) {
                const key = normalizeLabel(match[1].slice(1));
                if (!key) continue;
                let last = line;
                while (/^(?: {4}|\t)/.test(lexer.lineText(last + 1))) last++;
                if (!match[2] && last === line) continue;
                for (let i = line; i <= last; i++) this.lines.add(i);
                if (!this.notes.has(key)) this.notes.set(key, { line, last, prefix: text.length - match[2].length });
                continue;
            }
            const key = normalizeLabel(match[1]);
            const target = destination(match[2]);
            if (!key || !target) continue;
            this.lines.add(line);
            if (!this.links.has(key)) this.links.set(key, target);
        }
    }
}
