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
    expect(html).toBe('<pre><code class="language-ts">&lt;x&gt;\n</code></pre>\nunsafe');
});

test('empty overrides, nested calls and exceptions do not change subsequent renders', () => {
    const ast = parse('**text**');
    const before = JSON.stringify(ast);
    expect(render(ast, { renderers: { BOLD: () => '' } })).toBe('');
    expect(render(ast, { renderers: { BOLD: () => compile('**inner**') } })).toBe('<b>inner</b>');
    expect(() => render(ast, { renderers: { BOLD: () => { throw new Error('stop'); } } })).toThrow('stop');
    expect(render(ast)).toBe('<b>text</b>');
    expect(JSON.stringify(ast)).toBe(before);
});

test('parser options and custom rendering work together', () => {
    expect(compile('---\nraw\n---\n**hello**', {
        frontMatter: true,
        renderers: { BOLD: ({ renderChildren }) => `<strong>${renderChildren()}</strong>` },
    })).toBe('<strong>hello</strong>');
});

test('link overrides render escaped labels and nested image overrides', () => {
    expect(compile('[A & B](x) [![photo](pic)](y)', { renderers: {
        LINK: ({ renderChildren }) => renderChildren(),
        IMAGE: ({ node }) => node.alt === 'photo' ? '<picture></picture>' : '',
    } })).toBe('A &amp; B <picture></picture>');
});
