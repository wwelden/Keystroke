interface Autolink {
    text: string;
    url: string;
    length: number;
}

function validHost(host: string): boolean {
    return host.length <= 253 && host.split('.').every(label =>
        /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

function email(text: string): boolean {
    const [local, domain, extra] = text.split('@');
    return extra === undefined && !!domain && validHost(domain) &&
        /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local);
}

function webUrl(text: string): boolean {
    const match = /^https?:\/\/([^/?#:]+)(?::(\d{1,5}))?(?:[/?#]|$)/i.exec(text);
    return !!match && validHost(match[1]) && (!match[2] || Number(match[2]) <= 65535);
}

export function autolink(line: string, index: number, closer?: string): Autolink | undefined {
    const source = line.slice(index);
    if (source.startsWith('<')) {
        const match = /^<([^<>\s"\\\x00-\x1f]+)>/.exec(source);
        if (!match) return;
        const text = match[1];
        if (email(text)) return { text, url: 'mailto:' + text, length: match[0].length };
        if (webUrl(text)) return { text, url: text, length: match[0].length };
        return;
    }

    if (index && !/[\s(*_~]/.test(line[index - 1])) return;
    let depth = 0;
    let end = 0;
    for (const ch of source) {
        if (/[\s<>"'`*\\\x00-\x1f]/.test(ch)) break;
        if (ch === '(') depth++;
        if (ch === ')') {
            if (!depth) break;
            depth--;
        }
        end += ch.length;
    }
    while (end && /[.,;:!?\]}]/.test(source[end - 1])) end--;
    let text = source.slice(0, end);
    if (closer && text.endsWith(closer)) text = text.slice(0, -closer.length);
    if (webUrl(text)) return { text, url: text, length: text.length };
}
