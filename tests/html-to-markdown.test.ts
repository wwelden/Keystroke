import { compile } from '../src/index';
import { convert } from '../src/convert/index';
import { htmlToLatexBodyOnly } from '../src/html/index';

const markdown = (input: string) => convert(input, { from: 'html', to: 'markdown' });
const roundTrip = (input: string) => compile(markdown(input));

test('headings, paragraphs, nested marks and entities survive a semantic round trip', () => {
    const input = '<h2>Title</h2><p>Tom &amp; Jerry <strong>bold <em>nested</em></strong></p><p>&#x1F600; &lt;tag&gt;</p>';
    expect(markdown(input)).toBe('## Title\n\nTom & Jerry **bold *nested***\n\n😀 \\<tag\\>');
    expect(roundTrip(input)).toBe('<h2>Title</h2>\n<p>Tom &amp; Jerry <b>bold <i>nested</i></b></p>\n<p>😀 &lt;tag&gt;</p>\n');
});

test('spaces between inline elements, hard breaks and nonbreaking spaces survive', () => {
    expect(markdown('<b>one</b> <i>two</i>')).toBe('**one** *two*');
    expect(roundTrip('<p>A&nbsp;B<br>next</p>')).toBe('<p>A\u00a0B<br>\nnext</p>\n');
    expect(markdown('<div>one</div><div><p>two</p>three</div>')).toBe('one\n\ntwo\n\nthree');
});

test('linked images preserve decoded labels, titles and destinations', () => {
    const source = '<a href="/page?a=1&amp;b=2"><img src="a b.png" alt="A [B] &amp; C" title="Hi"></a>';
    expect(roundTrip(source)).toBe('<p><a href="/page?a=1&amp;b=2"><img src="a%20b.png" alt="A [B] &amp; C" title="Hi"></a></p>\n');
    expect(markdown('<a href="a(b)" title="A &amp; B"><b>label</b></a>')).toBe('[label](a%28b%29 "A & B")');
    expect(markdown('<img alt="fallback"><a href="data:text/plain,hi">label</a>')).toBe('fallbacklabel');
    expect(htmlToLatexBodyOnly('<p>before<img src="a.png" alt="A">after</p>')).toBe('beforeafter');
});

test('list indentation and ordered start values survive', () => {
    const input = '<ol start="3"><li>one<ul><li>two</li></ul></li><li>three</li></ol>';
    expect(markdown(input)).toBe('3. one\n   - two\n4. three');
    expect(roundTrip(input)).toBe('<ol start="3"><li>one<ul><li>two</li>\n</ul>\n</li>\n<li>three</li>\n</ol>\n');
    expect(markdown('<ul><li><p>first</p><p>second</p></li></ul>')).toBe('- first second');
});

test('code uses longer delimiters and retains whitespace', () => {
    const inline = '<code>a  b</code> and <code>x`y</code> and <code>`</code>';
    expect(roundTrip(inline)).toBe('<p>' + inline + '</p>\n');
    expect(roundTrip('<code>x`y\\</code>')).toBe('<p><code>x`y\\</code></p>\n');
    const pre = '<pre><code class="language-js">  a &lt; b\n\n```\n</code></pre>';
    expect(markdown(pre)).toBe('````js\n  a < b\n\n```\n````');
    expect(roundTrip(pre)).toBe(pre + '\n');
});

test.each(['*literal*', '[not](url)', '- no list', '1. no list', '# no heading', '~~text~~',
    'snake_case', 'https://example.org/a_b', '`code`', '$price$', 'C:\\docs', '---'])(
    'literal punctuation stays prose for %s', value => {
        expect(roundTrip('<p>' + value + '</p>')).toBe('<p>' + value + '</p>\n');
    });

test('transparent markup keeps its text and non-document content is omitted', () => {
    expect(markdown('<script>hidden</script><style>css</style><custom>hello</custom><!-- note -->')).toBe('hello');
    expect(markdown('')).toBe('');
});
