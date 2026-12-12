import { analyze, compile, NewlineNode, ParagraphNode, parse, render, TokenType } from '../src/index';

test.each([
    ['', ''],
    [' \t\n\n', ''],
    ['First\n\nSecond', '<p>First</p>\n<p>Second</p>\n'],
    ['\nFirst  \n \t\n\nSecond\n', '<p>First</p>\n<p>Second</p>\n'],
    ['a\nb', '<p>a\nb</p>\n'],
    ['a \r\n  **b**', '<p>a\n<b>b</b></p>\n'],
    ['a   \nb', '<p>a<br>\nb</p>\n'],
    ['a\\\rb', '<p>a<br>\nb</p>\n'],
    ['a\\\\\nb', '<p>a\\\nb</p>\n'],
    ['a\\ \nb', '<p>a\\\nb</p>\n'],
    ['a\\\n\nb', '<p>a\\</p>\n<p>b</p>\n'],
    ['a\n[x]: /target\nb', '<p>a</p>\n<p>b</p>\n'],
])('groups top-level prose in %j', (input, html) => {
    expect(compile(input)).toBe(html);
    expect(render(analyze(input).ast)).toBe(html);
});

test.each([
    ['# Title', '<h1>Title</h1>\n'],
    ['- item', '<ul><li>item</li>\n</ul>\n'],
    ['> quote', '<blockquote>quote</blockquote>\n'],
    ['---', '<hr>\n'],
    ['```\ncode\n```', '<pre><code>code\n</code></pre>\n'],
])('ends paragraphs around %j without extra breaks', (block, html) => {
    expect(compile('a  \n' + block + '\nb')).toBe('<p>a</p>\n' + html + '<p>b</p>\n');
});

test('paragraphs and explicit break markers retain original source ranges', () => {
    const source = '😀\r\na  \r\nb\\\nc\n\nend';
    const [first, second] = parse(source).children;
    expect(first).toBeInstanceOf(ParagraphNode);
    expect(second.type).toBe(TokenType.PARAGRAPH);
    expect(source.slice(first.range!.start.offset, first.range!.end.offset)).toBe(source.split('\n\n')[0]);
    const breaks = first.children.filter((child): child is NewlineNode => child instanceof NewlineNode);
    expect(breaks.map(node => node.kind)).toEqual(['soft', 'hard', 'hard']);
    expect(breaks.map(node => source.slice(node.range!.start.offset, node.range!.end.offset)))
        .toEqual(['\r\n', '  \r\n', '\\\n']);
});

test('legacy mode preserves flat prose, escaping and each newline', () => {
    const input = 'a\n\n<b>\n';
    const options = { paragraphs: false };
    expect(parse(input, options).children[0].type).toBe(TokenType.TEXT);
    expect(compile(input, options)).toBe('a<br>\n<br>\n&lt;b&gt;<br>\n');
    expect(render(analyze(input, options).ast)).toBe(compile(input, options));
});
