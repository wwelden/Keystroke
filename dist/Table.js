// Keep offsets into the untrimmed line for diagnostics. A matched code
// span protects its pipes, but an unmatched backtick does not.
export function splitRow(line) {
    if (!line.includes('|'))
        return;
    const pipes = [];
    let ticks = 0;
    let beforeCode = 0;
    for (let i = 0; i < line.length; i++) {
        if (line[i] === '\\' && !ticks) {
            i++;
        }
        else if (line[i] === '`') {
            const start = i;
            while (line[i + 1] === '`')
                i++;
            const length = i - start + 1;
            if (!ticks) {
                ticks = length;
                beforeCode = pipes.length;
            }
            else if (length === ticks) {
                ticks = 0;
                pipes.length = beforeCode;
            }
        }
        else if (line[i] === '|') {
            pipes.push(i);
        }
    }
    if (!pipes.length)
        return;
    const cells = [];
    let start = 0;
    for (const end of [...pipes, line.length]) {
        const raw = line.slice(start, end);
        const text = raw.trim();
        if (text || (start > 0 && end < line.length)) {
            cells.push({ text, offset: start + raw.length - raw.trimStart().length });
        }
        start = end + 1;
    }
    return cells.length ? cells : undefined;
}
export function alignments(line, width) {
    const cells = splitRow(line);
    if (!cells || cells.length !== width)
        return;
    const result = [];
    for (const { text } of cells) {
        if (!/^:?-+:?$/.test(text))
            return;
        const left = text.startsWith(':');
        const right = text.endsWith(':');
        result.push(left && right ? 'center' : left ? 'left' : right ? 'right' : null);
    }
    return result;
}
