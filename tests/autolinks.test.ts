import { compile, LinkNode, parse } from '../src/index';

const anchor = (url: string, label = url) => `<a href="${url}">${label}</a>`;

test.each([
    ['<https://a.example/a_b>', anchor('https://a.example/a_b')],
    ['Contact <a.b+tag@ex-ample.org>.', 'Contact ' + anchor('mailto:a.b+tag@ex-ample.org', 'a.b+tag@ex-ample.org') + '.'],
    ['See (https://x.org/a(b(c))).', 'See (' + anchor('https://x.org/a(b(c))') + ').'],
    ['**https://example.org**', '<b>' + anchor('https://example.org') + '</b>'],
    ['http://localhost:8080/test, ok', anchor('http://localhost:8080/test') + ', ok'],
    ['https://ex.com/a_b ok', anchor('https://ex.com/a_b') + ' ok'],
    ['<HTTPS://x.org/?a=1&b=2>', anchor('HTTPS://x.org/?a=1&amp;b=2')],
    ['x<https://x.org>y', 'x' + anchor('https://x.org') + 'y'],
    ['`https://x.org`', '<code>https://x.org</code>'],
    ['[https://x.org](page)', anchor('page', 'https://x.org')],
    ['[x](javascript:alert(1))', 'x'],
    ['[a & b](/a?b=1&c=2)', anchor('/a?b=1&amp;c=2', 'a &amp; b')],
])('renders %j', (source, html) => expect(compile(source)).toBe(`<p>${html}</p>\n`));

test.each(['https://', 'https:///a', 'foohttps://x.org', 'www.example.org', 'a@b.org', '<a..b@example.org>',
    '<name@-host.org>', '<javascript:alert(1)>', '<https://x.org', 'https://bad..org', '```\nhttps://x.org\n```'])(
    'does not create a link for %j', source => expect(compile(source)).not.toContain('<a '));

test('autolink ranges exclude punctuation and include angle brackets', () => {
    const input = '😀\r\nhttps://foo.example/test!, <a@b.org>';
    const links = parse(input).children[0].children.filter(node => node instanceof LinkNode);
    expect(links.map(link => input.slice(link.range!.start.offset, link.range!.end.offset)))
        .toEqual(['https://foo.example/test', '<a@b.org>']);
});

test('recognizes URLs in inline table cells', () => {
    expect(compile('| A |\n| --- |\n| https://x.org |')).toContain('<td>' + anchor('https://x.org') + '</td>');
});
