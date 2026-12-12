import { parse, render } from '../src/index';
import { parseHtml, Renderer as HtmlRenderer } from '../src/html/index';
import { parseLatex } from '../src/latex/index';
import { fromMarkdown } from '../src/convert/markdown';
import { fromHtml } from '../src/convert/html';
import { fromLatex } from '../src/convert/latex';

const markdown = (source: string) => fromMarkdown(parse(source));
const html = (source: string) => fromHtml(parseHtml(source).document);
const latex = (source: string) => fromLatex(parseLatex(source).document);

test.each([
    {
        name: 'heading, inline formatting, links and code',
        md: '# Title\nHello **world** and *more* [site](/a) `code`.',
        html: '<h1>Title</h1><p>Hello <strong>world</strong> and <em>more</em> <a href="/a">site</a> <code>code</code>.</p>',
        tex: String.raw`\section{Title}
Hello \textbf{world} and \textit{more} \href{/a}{site} \texttt{code}.`,
        kinds: ['heading', 'paragraph'],
    },
    {
        name: 'two paragraphs and a hard break',
        md: 'One  \nTwo\n\nThree',
        html: '<p>One<br>Two</p><p>Three</p>',
        tex: 'One\\\\Two\n\nThree',
        kinds: ['paragraph', 'paragraph'],
    },
    {
        name: 'unordered list',
        md: '- One\n- Two',
        html: '<ul><li>One</li><li>Two</li></ul>',
        tex: String.raw`\begin{itemize}\item One\item Two\end{itemize}`,
        kinds: ['list'],
    },
    {
        name: 'ordered list',
        md: '1. One\n2. Two',
        html: '<ol><li>One</li><li>Two</li></ol>',
        tex: String.raw`\begin{enumerate}\item One\item Two\end{enumerate}`,
        kinds: ['list'],
    },
])('equivalent $name across all three ASTs', fixture => {
    const expected = markdown(fixture.md);
    expect(expected.children.map(node => node.kind)).toEqual(fixture.kinds);
    expect(html(fixture.html)).toEqual(expected);
    expect(latex(fixture.tex)).toEqual(expected);
});

test('code stays literal and structured table cells retain header flags', () => {
    expect(html('<pre><code>a &lt; b</code></pre>')).toEqual(latex('\\begin{verbatim}\na < b\n\\end{verbatim}'));
    expect(markdown('```js\na < b\n```').children).toEqual([{ kind: 'codeBlock', value: 'a < b\n', language: 'js' }]);
    const table = markdown('| A | B |\n| --- | --- |\n| C | D |');
    expect(html('<table><tr><th>A</th><th>B</th></tr><tr><td>C</td><td>D</td></tr></table>')).toEqual(table);
    expect(latex(String.raw`\begin{tabular}{cc} C & D \\ \end{tabular}`)).toEqual(
        html('<table><tr><td>C</td><td>D</td></tr></table>'));
});

test('math remains source data and HTML dollars stay text', () => {
    expect(markdown('a $x^2$')).toEqual(latex('a $x^2$'));
    expect(markdown('$$\nx^2\n$$').children).toEqual([{ kind: 'displayMath', value: 'x^2\n' }]);
    expect(latex('$$x^2$$').children).toEqual([{ kind: 'displayMath', value: 'x^2' }]);
    expect(html('<p>$x$</p>').children).toEqual([{ kind: 'paragraph', children: [{ kind: 'text', value: '$x$' }] }]);
});

test('adapting and editing the result leaves all original renderer outputs intact', () => {
    const md = parse('# Title\n3. **one**');
    const h = parseHtml('<h1>Title</h1><ol start="3"><li><b>one</b></li></ol>').document;
    const tex = parseLatex(String.raw`\begin{document}\section{Title}hello\end{document}`).document;
    const outputs = () => [render(md), new HtmlRenderer().renderBodyOnly(h), tex.renderHTML()];
    const before = outputs();
    const a = fromMarkdown(md);
    expect(a).toEqual(fromHtml(h));
    expect(a.children[1]).toMatchObject({ kind: 'list', ordered: true, start: 3 });
    for (const tree of [a, fromHtml(h), fromLatex(tex)]) {
        expect(tree.children[0]).toEqual({ kind: 'heading', level: 1, children: [{ kind: 'text', value: 'Title' }] });
        const heading = tree.children[0];
        if (heading.kind === 'heading') heading.children.length = 0;
    }
    expect(outputs()).toEqual(before);
});

test('heading spacing and nested marks normalize without flattening formatting', () => {
    expect(markdown('#   *Title*  ')).toEqual(html('<h1><em>Title</em></h1>'));
    const nested = markdown('**a *b***');
    expect(html('<b>a <i>b</i></b>')).toEqual(nested);
    expect(latex(String.raw`\textbf{a \textit{b}}`)).toEqual(nested);
});

test('Markdown extensions keep task state, image metadata and footnote labels', () => {
    expect(markdown('- [x] done\n  - nested').children[0]).toMatchObject({
        kind: 'list', children: [{ kind: 'item', checked: true, children: [
            { kind: 'text', value: ' done' }, { kind: 'list' },
        ] }],
    });
    expect(markdown('![alt](pic "title")\nA[^1]\n[^1]: abc').children[0]).toMatchObject({
        kind: 'paragraph', children: [
            { kind: 'image', alt: 'alt', url: 'pic', title: 'title' },
            { kind: 'break', hard: false }, { kind: 'text', value: 'A[^1]' },
        ],
    });
});

test('unsupported environments retain their name and readable content', () => {
    expect(latex(String.raw`\begin{custom}hello\end{custom}`).children).toEqual([
        { kind: 'paragraph', children: [
            { kind: 'unsupported', name: 'custom', children: [{ kind: 'text', value: 'hello' }] },
        ] },
    ]);
});

test.each([
    ['3.5', 3], ['5abc', 5], ['1e2', 1], ['9e2', 9], [' +4 ', 4], ['-2x', -2],
    ['0', 0], ['0x10', 0], ['', 1], ['abc5', 1], ['9007199254740992', 1],
] as const)('reads HTML list start %j as a leading signed decimal integer', (attribute, start) => {
    const source = `<ol start="${attribute}"><li>item</li></ol>`;
    expect(html(source).children[0]).toMatchObject({ kind: 'list', ordered: true, start });
});
