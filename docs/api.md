# Keystroke API

Choose an import path to browse the functions, classes and types for each conversion.

- {@link keystroke} converts Markdown to HTML.
- {@link keystroke/html} converts HTML to LaTeX.
- {@link keystroke/latex} converts LaTeX to HTML.
- {@link keystroke/convert} supports all six directions between Markdown, HTML and LaTeX.

## Select a conversion

{@link keystroke/convert!convert} takes a {@link keystroke/convert!ConvertOptions}
object. Markdown to HTML produces a fragment. Converting HTML or LaTeX to Markdown returns editable text and takes no output options.
Other routes default to full documents. Set `bodyOnly` on those routes for a fragment.

```ts
import { convert } from 'keystroke/convert';

const markdown = convert('<p><em>Notes</em></p>', { from: 'html', to: 'markdown' });
const article = convert('# Hello\n\n$x^2$', { from: 'markdown', to: 'latex' });
const notes = convert(article, { from: 'latex', to: 'markdown' });
const body = convert('<b>Hello</b>', { from: 'html', to: 'latex', bodyOnly: true });
const html = convert(body, { from: 'latex', to: 'html', options: { title: 'Greeting' } });
```

Markdown to LaTeX emits an article with `amsmath` and `hyperref` by default.
Set `options: { frontMatter: true }` to omit leading metadata. Equations are
trusted TeX source.

Omit `options` for the direct converter’s default template. Unsupported
pairs throw a `TypeError`.

## Parse once and render twice

Use {@link keystroke!parse} to keep the syntax tree and {@link keystroke!render}
to change how it appears. See {@link keystroke!ParseOptions} and
{@link keystroke!RenderOptions} for the available settings.

```ts
import { parse, render } from 'keystroke';

const tree = parse('---\nauthor: Ada\n---\n# Notes', { frontMatter: true });
const plain = render(tree);
const linked = render(tree, { headingAnchors: true });
```

For a single pass use {@link keystroke!compile}. The alias
`compileMarkdown` is deprecated. Use {@link keystroke!analyze} to get the tree
and warnings together.

## Convert HTML to LaTeX

Pass {@link keystroke/html!RenderOptions} to {@link keystroke/html!htmlToLatex}
to choose the document class and include standard packages.

```ts
import { htmlToLatex } from 'keystroke/html';

const document = htmlToLatex('<h1>Notes</h1>', {
    includeDocumentClass: true,
    documentClass: 'report',
    includePackages: true,
});
```

## Convert LaTeX to HTML

Pass `bodyOnly` to {@link keystroke/latex!latexToHtml} to embed a fragment in
an existing page. For a full page, see {@link keystroke/latex!RenderOptions}.

```ts
import { latexToHtml } from 'keystroke/latex';

const fragment = latexToHtml('\\textbf{Notes}', { bodyOnly: true });
// <strong>Notes</strong>
```

## Input trust

The Markdown renderer escapes prose and math. Custom renderer callbacks
return trusted HTML. The converters are not sanitizers. Sanitize HTML from untrusted sources before
inserting it into a page. Use trusted renderer callbacks, CSS and LaTeX
options. Treat generated LaTeX as source code and only compile trusted input.
