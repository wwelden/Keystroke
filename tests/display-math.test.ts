import { analyze, compile, parse, tokenize } from '../src/index';

test('display math preserves literal TeX, blank lines and escaped HTML', () => {
    const input = '$$\n\\frac{x^2}{y_1}\n\na < b & c > "d"\n$$\n# Next';
    expect(compile(input)).toBe('<div class="math-display">\\frac{x^2}{y_1}\n\na &lt; b &amp; c &gt; &quot;d&quot;\n</div>\n<h1>Next</h1>\n');
    expect(analyze(input).diagnostics).toEqual([]);
});

test('one block token and AST node cover the original CRLF source through the closing line', () => {
    const input = 'before\r\n$$\r\nx\r\n$$\r\nafter';
    const block = parse(input).children[1];
    expect(block).toMatchObject({ type: 'DISPLAY_MATH', value: 'x\n', children: [] });
    expect(tokenize(input)[2].range).toEqual(block.range);
    expect(input.slice(block.range!.start.offset, block.range!.end.offset)).toBe('$$\r\nx\r\n$$\r\n');
});

test('unclosed delimiter stays literal and does not consume later Markdown', () => {
    expect(compile('$$\n**next**')).toBe('<p>$$\n<b>next</b></p>\n');
    expect(compile('$$')).toBe('<p>$$</p>\n');
});

test('fenced code cannot supply display delimiters', () => {
    expect(compile('$$\n```\n$$\n```')).toBe('<p>$$</p>\n<pre><code>$$\n</code></pre>\n');
    expect(compile('```\n$$\nx\n$$\n```')).toBe('<pre><code>$$\nx\n$$\n</code></pre>\n');
});

test('math is opaque to reference definitions and surrounding inline parsing', () => {
    expect(compile('$$\n[x]: /url\n**x**\n$$\n[x] $x$')).toBe(
        '<div class="math-display">[x]: /url\n**x**\n</div>\n<p>[x] <span class="math">x</span></p>\n');
});

test('a closing delimiter at EOF and an empty body are valid', () => {
    expect(compile('$$\n$$')).toBe('<div class="math-display"></div>\n');
});
