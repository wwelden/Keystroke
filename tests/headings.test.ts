import { compile, outline, parse, render, Renderer } from '../src/index';

test('IDs and accessible anchors are opt-in and labels are escaped', () => {
    const source = '# A & "B"';
    expect(compile(source)).toBe('<h1>A & "B"</h1>\n');
    expect(compile(source, { headingIds: true })).toBe('<h1 id="a-b">A & "B"</h1>\n');
    expect(compile(source, { headingAnchors: true })).toBe(
        '<h1 id="a-b">A & "B" <a href="#a-b" aria-label="Permalink to A &amp; &quot;B&quot;">#</a></h1>\n');
});

test('formatted labels use visible text and preserve Unicode', () => {
    const ast = parse('## **Café** [日本語](/path) `v2` ![logo](img) $x^2$');
    expect(outline(ast)).toEqual([{ level: 2, label: 'Café 日本語 v2 logo x2', target: 'café-日本語-v2-logo-x2' }]);
    expect(render(ast, { headingIds: true })).toContain('<h2 id="café-日本語-v2-logo-x2"><b>Café</b>');
});

test('collisions, composed Unicode, punctuation and empty labels are stable per render', () => {
    const ast = parse('# Café\n# Café 2\n## Cafe\u0301\n# !!!\n#\n# Section');
    const renderer = new Renderer({ headingAnchors: true });
    const html = renderer.render(ast);
    const ids = ['café', 'café-2', 'café-3', 'section', 'section-2', 'section-3'];
    expect(outline(ast).map(entry => entry.target)).toEqual(ids);
    for (const id of ids) {
        expect(html).toContain(`id="${id}"`);
        expect(html).toContain(`href="#${id}"`);
    }
    expect(renderer.render(ast)).toBe(html);
    expect(render(ast)).not.toContain(' id=');
});

test('depth filtering retains original levels and document-wide IDs', () => {
    const ast = parse('# Topic\n### Topic\n```\n## Hidden\n```\n###### Deep');
    expect(outline(ast, { minDepth: 2, maxDepth: 4 })).toEqual([{ level: 3, label: 'Topic', target: 'topic-2' }]);
    expect(outline(ast).map(entry => entry.level)).toEqual([1, 3, 6]);
    expect(outline(parse('Just prose'))).toEqual([]);
    expect(render(ast, { headingIds: true })).toContain('<h3 id="topic-2">');
});

test('footnote targets are reserved and delegated headings retain their IDs', () => {
    const ast = parse('# fn-1\n# fnref-1-1\nNote[^n]\n[^n]: example');
    expect(outline(ast).map(entry => entry.target)).toEqual(['fn-1-2', 'fnref-1-1-2']);
    const html = render(ast, { headingIds: true, renderers: { HEADER1: ({ renderDefault }) => renderDefault() } });
    expect(html).toContain('<h1 id="fn-1-2">');
    expect(html.match(/id="fn-1"/g)).toHaveLength(1);
});

test('outline and permalinks use rendered HTML text and decode entities once', () => {
    const ast = parse('# Tom &amp; Jerry\n# <em>Hello</em>\n# Hello\n# <span title="a > b">**Caf&#233;**</span> &lt;x&gt;');
    expect(outline(ast)).toEqual([
        { level: 1, label: 'Tom & Jerry', target: 'tom-jerry' },
        { level: 1, label: 'Hello', target: 'hello' },
        { level: 1, label: 'Hello', target: 'hello-2' },
        { level: 1, label: 'Café <x>', target: 'café-x' },
    ]);
    const html = render(ast, { headingAnchors: true });
    expect(html).toContain('aria-label="Permalink to Tom &amp; Jerry"');
    expect(html).toContain('<h1 id="hello"><em>Hello</em>');
    expect(html).toContain('aria-label="Permalink to Café &lt;x&gt;"');
});

test('code, link labels and image descriptions keep literal HTML text', () => {
    const ast = parse('# <b>Text</b> `<em>&amp;</em>` [A &amp; B](url) ![<tag>](pic)');
    expect(outline(ast)[0].label).toBe('Text <em>&amp;</em> A &amp; B <tag>');
});
