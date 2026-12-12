import { compile, parse, LinkNode } from '../src/index';

test('full, collapsed and shortcut references share the first definition', () => {
    const source = '[go][My  Doc] [my doc][] [MY DOC]\n[my\tdoc]: /one "A & B"\n[MY DOC]: /two';
    expect(compile(source)).toBe(['go', 'my doc', 'MY DOC'].map(label =>
        `<a href="/one" title="A &amp; B">${label}</a>`).join(' ') + '<br>\n');
});

test('references work in either order, including images inside links', () => {
    const source = "[img]: <a.png> 'Photo'\n[page]: /p\n[![alt][img]][page]";
    expect(compile(source)).toBe('<a href="/p"><img src="a.png" alt="alt" title="Photo"></a>');
    expect(compile('[x]: a.png\n![x][] ![x]')).toBe('<img src="a.png" alt="x"> <img src="a.png" alt="x">');
});

test('missing labels stay literal and explicit destinations take priority', () => {
    expect(compile('[x]: /url\n[missing][next](page)')).toBe('[missing]<a href="page">next</a>');
    expect(compile('[x]: /url\n[x][missing] ![missing] [x](other)')).toBe('[x][missing] ![missing] <a href="other">x</a>');
});

test('fences and inline code keep definitions and uses literal', () => {
    const input = '```\n[x]: /hidden\n[y]\n```\n[y]: /shown\n[x] `[y]`';
    expect(compile(input)).toBe('<pre><code>[x]: /hidden\n[y]\n</code></pre>\n[x] <code>[y]</code>');
});

test('reference destinations follow inline link and image policies', () => {
    expect(compile('[bad]: javascript:alert(1)\n[unsafe][bad] ![pic][bad]')).toBe('unsafe pic');
});

test('cell references and their original ranges survive CRLF', () => {
    const input = '[id]: /ok (a title)\r\n|a|\r\n|---|\r\n|[go][id]|';
    const link = parse(input).children[0].children[1].children[0].children[0] as LinkNode;
    expect(link).toMatchObject({ text: 'go', url: '/ok', title: 'a title' });
    expect(input.slice(link.range!.start.offset, link.range!.end.offset)).toBe('[go][id]');
});

test('malformed definitions and footnote syntax are not link definitions', () => {
    expect(compile('[x]: /one bad title\n[x]')).not.toContain('<a ');
    expect(compile('[^x]: /note\n[^x]')).not.toContain('href="/note"');
});
