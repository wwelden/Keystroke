import { compile, parse, render, RendererOverrides, TokenType } from '../src/index';

test('nested overrides receive typed nodes and can delegate without recursion', () => {
    const renderers: RendererOverrides = {
        [TokenType.HEADER2]: ({ node, renderChildren }) =>
            `<section data-level="${node.level}">${renderChildren().trim()}</section>`,
        BOLD: ({ renderDefault }) => `<mark>${renderDefault()}</mark>`,
        LINK: ({ node, renderDefault }) => node.url === '/local' ? '<span>local</span>' : renderDefault(),
    };
    const source = '## **[go](/local)** [other](/other)';
    const expected = '<section data-level="2"><mark><b><span>local</span></b></mark> <a href="/other">other</a></section>';
    expect(compile(source, { renderers })).toBe(expected);
    expect(render(parse(source), { renderers })).toBe(expected);
});

test('delegation retains built-in escaping and URL checks', () => {
    const input = '```ts\n<x>\n```\n[unsafe](javascript:alert(1))';
    const html = compile(input, { renderers: {
        CODE_BLOCK: ({ node, renderDefault }) => node.language === 'ts' ? renderDefault() : '',
        LINK: ({ renderDefault }) => renderDefault(),
    } });
    expect(html).toBe('<pre><code class="language-ts">&lt;x&gt;\n</code></pre>\n<p>unsafe</p>\n');
});

test('empty overrides, nested calls and exceptions do not change subsequent renders', () => {
    const ast = parse('**text**');
    const before = JSON.stringify(ast);
    expect(render(ast, { renderers: { BOLD: () => '' } })).toBe('<p></p>\n');
    expect(render(ast, { renderers: { BOLD: () => compile('**inner**', { paragraphs: false }) } })).toBe('<p><b>inner</b></p>\n');
    expect(() => render(ast, { renderers: { BOLD: () => { throw new Error('stop'); } } })).toThrow('stop');
    expect(render(ast)).toBe('<p><b>text</b></p>\n');
    expect(JSON.stringify(ast)).toBe(before);
});

test('parser options and custom rendering work together', () => {
    expect(compile('---\nraw\n---\n**hello**', {
        frontMatter: true,
        renderers: { BOLD: ({ renderChildren }) => `<strong>${renderChildren()}</strong>` },
    })).toBe('<p><strong>hello</strong></p>\n');
});

test('link overrides render escaped labels and nested image overrides', () => {
    expect(compile('[A & B](x) [![photo](pic)](y)', { renderers: {
        LINK: ({ renderChildren }) => renderChildren(),
        IMAGE: ({ node }) => node.alt === 'photo' ? '<picture></picture>' : '',
    } })).toBe('<p>A &amp; B <picture></picture></p>\n');
});

test.each(['builtin', 'renderDefault', 'renderChildren'] as const)(
    'mixed link labels honor TEXT overrides through %s', mode => {
        const source = '[before ![photo](pic) after](/url)';
        const renderers: RendererOverrides = {
            TEXT: ({ node }) => node.value.toUpperCase(),
        };
        if (mode !== 'builtin') renderers.LINK = context => context[mode]();
        const label = 'BEFORE <img src="pic" alt="photo"> AFTER';
        expect(compile(source, { renderers })).toBe(
            `<p>${mode === 'renderChildren' ? label : `<a href="/url">${label}</a>`}</p>\n`
        );
    }
);

test('default rendering of link text escapes once, including when delegated', () => {
    const source = '[a & ![photo](pic) <b>](/url)';
    const expected = '<p><a href="/url">a &amp; <img src="pic" alt="photo"> &lt;b&gt;</a></p>\n';
    expect(compile(source)).toBe(expected);
    expect(compile(source, { renderers: { TEXT: ({ renderDefault }) => renderDefault() } })).toBe(expected);
});
