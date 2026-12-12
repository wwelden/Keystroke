import { convert, type ConvertOptions } from '../src/convert/index';
import { compile } from '../src/index';
import { htmlToLatex, htmlToLatexBodyOnly } from '../src/html/index';
import { latexToHtml, latexToHtmlBodyOnly } from '../src/latex/index';

const html = '<h1>Title</h1><p>A &amp; <b>B</b></p>';
const tex = String.raw`\section{Title}A \textbf{word} and $x^2$`;

test('omitting options preserves the direct converter templates', () => {
    expect(convert(html, { from: 'html', to: 'latex' })).toBe(htmlToLatex(html));
    expect(convert(tex, { from: 'latex', to: 'html' })).toBe(latexToHtml(tex));
    expect(convert(tex, { from: 'latex', to: 'html', bodyOnly: false })).toBe(latexToHtml(tex));
    expect(convert(html, { from: 'html', to: 'latex', options: {} })).toBe(htmlToLatex(html, {}));
    expect(convert(tex, { from: 'latex', to: 'html', options: {} })).toBe(latexToHtml(tex, {}));
});

test('Markdown preserves parsing and rendering options', () => {
    const input = '---\nmetadata\n---\n# Intro\nHello';
    const options = { headingIds: true, frontMatter: true };
    expect(convert(input, { from: 'markdown', to: 'html' })).toBe(compile(input));
    expect(convert(input, { from: 'markdown', to: 'html', bodyOnly: true, options })).toBe(compile(input, options));
});

test('format-specific document options are forwarded unchanged', () => {
    const latexOptions = { includeDocumentClass: true, documentClass: 'report', includePackages: true };
    const htmlOptions = { title: 'Results', language: 'fr', mathDelimiters: true };
    expect(convert(html, { from: 'html', to: 'latex', options: latexOptions })).toBe(htmlToLatex(html, latexOptions));
    expect(convert(tex, { from: 'latex', to: 'html', options: htmlOptions })).toBe(latexToHtml(tex, htmlOptions));
});

test('body-only routes omit wrappers and can retain math delimiters', () => {
    expect(convert(html, { from: 'html', to: 'latex', bodyOnly: true })).toBe(htmlToLatexBodyOnly(html));
    expect(convert(tex, { from: 'latex', to: 'html', bodyOnly: true })).toBe(latexToHtmlBodyOnly(tex));
    const route = { from: 'latex', to: 'html', bodyOnly: true, options: { mathDelimiters: true } } as const;
    expect(convert(tex, route)).toBe(latexToHtml(tex, { bodyOnly: true, mathDelimiters: true }));
    expect(route.options).toEqual({ mathDelimiters: true });
});

test('rejects unsupported routes and conflicting options for typed and JS callers', () => {
    // @ts-expect-error identity conversions are unsupported
    expect(() => convert(html, { from: 'html', to: 'html' })).toThrow('Unsupported conversion: html to html');
    // @ts-expect-error the Markdown compiler does not emit a full document
    expect(() => convert('', { from: 'markdown', to: 'html', bodyOnly: false })).toThrow('fragment');
    // @ts-expect-error document options have no effect on a body-only result
    expect(() => convert(html, { from: 'html', to: 'latex', bodyOnly: true, options: {} })).toThrow('preamble');
    // @ts-expect-error title requires a document wrapper
    expect(() => convert(tex, { from: 'latex', to: 'html', bodyOnly: true, options: { title: 'A' } })).toThrow('mathDelimiters');
    // @ts-expect-error bodyOnly belongs to the route
    expect(() => convert(tex, { from: 'latex', to: 'html', options: { bodyOnly: true } })).toThrow('route');
    const unknown = JSON.parse('{"from":"other","to":"latex"}') as ConvertOptions;
    expect(() => convert('', unknown)).toThrow(TypeError);
});
