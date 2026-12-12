export function normalizeLabel(label) {
    return label.trim().replace(/\s+/g, ' ').toLowerCase();
}
export function destination(source) {
    const match = /^(?:<([^<>]*)>|([^<\s]\S*))(?:[ \t]+(?:"([^"]*)"|'([^']*)'|\(([^()]*)\)))?$/.exec(source.trim());
    if (!match)
        return;
    return { url: match[1] ?? match[2], title: match[3] ?? match[4] ?? match[5] };
}
export class References {
    constructor() {
        this.lines = new Set();
        this.links = new Map();
    }
    collect(lexer) {
        for (const { line, text } of lexer.definitionCandidates()) {
            const match = /^ {0,3}\[([^\[\]]+)\]:[ \t]*(.*)$/.exec(text);
            if (!match || match[1].startsWith('^'))
                continue;
            const key = normalizeLabel(match[1]);
            const target = destination(match[2]);
            if (!key || !target)
                continue;
            this.lines.add(line);
            if (!this.links.has(key))
                this.links.set(key, target);
        }
    }
}
