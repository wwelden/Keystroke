import { compile, LinkNode, MathNode, render, SubscriptNode, SuperscriptNode, Token, TokenType } from '../src/index';

test.each([
    ['hello <img src=x onerror=alert(1)>', 'hello &lt;img src=x onerror=alert(1)&gt;'],
    ['[click](javascript:alert(1))', 'click'],
    ['[x](" onmouseover="alert(1))', '<a href="&quot; onmouseover=&quot;alert(1)">x</a>'],
    ['$<script>alert(1)</script>$', '<span class="math">&lt;script&gt;alert(1)&lt;/script&gt;</span>'],
    ['A & "B" < C > D\'s', 'A &amp; &quot;B&quot; &lt; C &gt; D&#39;s'],
    ['`<tag> &`', '<code>&lt;tag&gt; &amp;</code>'],
    ['**<tag>**', '<b>&lt;tag&gt;</b>'],
    ['[<tag> &](#id)', '<a href="#id">&lt;tag&gt; &amp;</a>'],
])('escapes Markdown text exactly once for %j', (source, expected) => {
    expect(compile(source)).toBe(`<p>${expected}</p>\n`);
});

test('direct AST rendering escapes math, paragraph and fallback values', () => {
    const token = new Token(TokenType.TEXT, '<x>');
    expect(render(new MathNode(token, '<x>'))).toBe('<span class="math">&lt;x&gt;</span>');
    expect(render(new SuperscriptNode(token, '<x>'))).toBe('<sup>&lt;x&gt;</sup>');
    expect(render(new SubscriptNode(token, '<x>'))).toBe('<sub>&lt;x&gt;</sub>');
    expect(render({ type: TokenType.PARAGRAPH, value: '<x>', children: [] })).toBe('<p>&lt;x&gt;</p>\n');
    expect(render({ type: TokenType.LEFT_BRACE, value: '<x>', children: [] })).toBe('<span>&lt;x&gt;</span>\n');
});

test.each([' JaVaScRiPt:bad', 'java\tscript:bad', 'data:text/plain,hello'])(
    'keeps the escaped label when rejecting scheme %j', url => {
        expect(render(new LinkNode(new Token(TokenType.LINK, ''), '<x>', url))).toBe('&lt;x&gt;');
    });
