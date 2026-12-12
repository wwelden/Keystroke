import { MarkdownNode, SourceRange, Token, TokenType, parse, tokenize } from '../src/index';

function slice(input: string, { range }: { range?: SourceRange }) {
    if (!range) throw new Error('Missing source range');
    return input.slice(range.start.offset, range.end.offset);
}

test.each(['', '😀 hi\r\nhi\rhi', '----\n- [X] done', '```ts\r\nx\r\n```', '\0\\*'])(
    'tokens cover the original source %j exactly once', input => {
        const tokens = tokenize(input);
        expect(tokens.map(token => slice(input, token)).join('')).toBe(input);
        const eof = tokens[tokens.length - 1].range!;
        expect(eof.start.offset).toBe(input.length);
        expect(eof.start).toEqual(eof.end);
        expect(slice(input, parse(input))).toBe(input);
    }
);

test('offsets and columns count UTF-16 code units across repeated text and mixed line breaks', () => {
    const input = '😀 hi\r\nhi\rhi';
    const words = parse(input).children[0].children.filter(node => node.value === 'hi');
    expect(words.map(node => node.range?.start)).toEqual([
        { offset: 3, line: 1, column: 4 },
        { offset: 7, line: 2, column: 1 },
        { offset: 10, line: 3, column: 1 },
    ]);
});

test('nested nodes include their own delimiters and split operands precisely', () => {
    const input = '**bold *italic*** $x^2+y$ [![alt](img)](link)';
    const [bold, , math, , link] = parse(input).children[0].children;
    expect(slice(input, bold)).toBe('**bold *italic***');
    expect(slice(input, bold.children[2])).toBe('*italic*');
    expect(math.children.map(node => slice(input, node))).toEqual(['x', '^2', '+y']);
    expect(slice(input, link.children[0])).toBe('![alt](img)');
});

test('fences include both markers and the consumed newline', () => {
    const input = 'a\r\n```ts\r\nlet x\r\n```\r\nb';
    const fence = parse(input).children[1];
    expect(slice(input, fence)).toBe(input.slice(3, -1));
    expect(fence.range?.end).toEqual({ line: 5, column: 1, offset: input.length - 1 });
});

test('list items span descendants and stop before the next sibling', () => {
    const input = '- a\r\n  - b\r\n- c';
    const list = parse(input).children[0];
    expect(slice(input, list)).toBe(input);
    expect(slice(input, list.children[0])).toBe('- a\r\n  - b');
    expect(slice(input, list.children[0].children[2])).toBe('- b');
});

test('every child stays within its parent across block and inline constructs', () => {
    const input = ' # title\n> `a\\` and ~~b~~\n---\n\t- [x] $x^(a+b)$\n**unfinished';
    function check(node: MarkdownNode) {
        const range = node.range!;
        let offset = range.start.offset;
        for (const child of node.children) {
            expect(child.range!.start.offset).toBeGreaterThanOrEqual(offset);
            offset = child.range!.end.offset;
            expect(offset).toBeLessThanOrEqual(range.end.offset);
            check(child);
        }
    }
    check(parse(input));
    expect(new Token(TokenType.TEXT, 'manual').range).toBeUndefined();
});
