<img src="public/favicon.svg" width="64" height="64" alt="">

# Keystroke
A markdown parser and compiler written in TypeScript

**Live demo:** https://keystroke-xi.vercel.app — convert between Markdown, HTML and LaTeX.

The playground starts with Markdown → HTML. Use Tab and the arrow keys to
choose input and output formats. Choosing the current output as input
reverses the direction. Switching formats keeps the same draft, including
unsaved edits. HTML renders in a sandboxed proof. Markdown and LaTeX
appear as selectable source. On small screens, choose **Proof** to see the
result. Markdown samples and syntax shortcuts appear for Markdown input.
The warnings and **Under the hood** drawer below apply to Markdown → HTML.

**[API reference](https://keystroke-xi.vercel.app/api/)** covers the types,
options and examples for `keystroke`, `keystroke/html`, `keystroke/latex` and
`keystroke/convert`.
Run `bun run build:docs` to generate `public/api/index.html` locally. CI runs
the same build and fails on unresolved TypeDoc references.

Select **Share** to generate a link, then **Copy link**. Anyone with the
link can read the source and both formats. Keep private information out of
examples. The browser encodes the example in a versioned URL fragment
(`#ks=1:input:output:source`, up to 16,384 encoded characters). The fragment
stays out of the HTTP request, but can appear in browser history.

Shared examples open with remote images blocked. Edits to them are temporary.
Choose **Return to draft** or **Back to playground** to leave the example.
Malformed, oversized and unsupported links leave the current text intact.

Choose **Download HTML**, **Download LaTeX** or **Download Markdown** in
the proof to save the current output locally as UTF-8. HTML files contain
the compiled fragment with a UTF-8 byte order mark for local viewing.
For Markdown → HTML, open **Under the hood** and choose **Download AST JSON**
to save the complete syntax tree, including collapsed branches. A failed
conversion disables its output download until the next successful edit.

The playground underlines unmatched delimiters and lists warnings above the
editor while continuing to render the preview. Select a warning to jump to
its source. From the editor, Shift+Tab reaches the last warning and Enter
selects the affected text. Correcting the Markdown clears the warning.

Open **Under the hood** to explore the syntax tree. Each branch shows its
direct child count, excluding spaces and newlines. Use the chevron to toggle
a branch or select a node label to highlight its Markdown in the editor.
Both controls support Enter and Space. Moving the caret reveals the smallest
enclosing node. On narrow screens, selecting a node closes the drawer to
show the source. Closing the drawer preserves collapsed branches until the
source changes.

The drawer shows compiler time for the current draft. Edits made with the
drawer closed show combined lexing and parsing time. Edit with it open to
see them separately. Opening the drawer reuses the last compile.

**Lex** measures setup of the main lexer and each token request, including
lookahead. **Parse** covers the rest of analysis, including nested parsers
and diagnostics. **Render** measures HTML generation. **Total** excludes
highlighting, preview updates and building the drawer’s token and tree views.
Reading the clock for each token adds overhead while the drawer is open,
and short stages can round to zero.

## Features

- **Markdown Parser**: Supports headers, bold, italic, strikethrough, lists, blockquotes, links, and more
- **Math Expressions**: Parse mathematical notation with superscript (`^`) and subscript (`~`) support
- **Checklists**: Support for GitHub-style task lists with `- [ ]` and `- [x]`
- **TypeScript**: Fully typed codebase with comprehensive test coverage
- **Modular Architecture**: Separate lexer, parser, AST, and renderer components

## Supported Markdown Elements

- **Headers**: `# H1` through `###### H6`
- **Text Formatting**: `**bold**`, `*italic*`, `~~strikethrough~~`
- **Lists**:
  - Unordered: `* item` or `- item`
  - Ordered: `1. item`. A list keeps the number it starts at, so one that begins `3. item` renders from 3
  - Indent a marker to nest a list inside the preceding item. Return to the previous indentation for a sibling. Tabs advance to the next multiple of four columns. A blank line ends the list.
  - Checklists: `- [ ] todo` and `- [x] done`
- **Blockquotes**: `> quoted text`
- **Escapes**: Backslash before ASCII punctuation, e.g. `\*literal\*`. Code and math preserve backslashes.
- **Images**: `![alt](photo.png "Optional title")` or `![](photo.png)` for decorative images. Relative and HTTP(S) sources are supported. Other schemes render the alt text.
- **Links**: `[text](url)` supports relative destinations, HTTP(S) and mailto. Other schemes render the label alone.
- **Automatic links**: `<https://example.org>`, `<name@example.org>` and bare HTTP(S) URLs with ASCII hostnames. Bare URLs can start a line, follow whitespace or appear inside parentheses or emphasis. Balanced parentheses stay in the URL. Trailing sentence punctuation stays outside. Bare email addresses and `www.example.org` remain text.
- **Code**: `` `inline code` ``, and fenced code blocks between lines of three or more backticks, with an optional language (`` ```ts ``)
- **Math**: `$x^2 + y~1$` with superscript and subscript
- **Horizontal Rules**: `---`

### Display math

Place `$$` on separate opening and closing lines. Each delimiter accepts up to
three leading spaces and optional trailing spaces or tabs.

```md
$$
f(x) = \frac{x^2}{2}
  + y
$$
```

The `DisplayMathNode` stores the equation in `value`, including blank lines
and the final newline before the closing delimiter. Line endings normalize
to LF. The renderer escapes the equation inside `<div class="math-display">`.
An unmatched delimiter stays literal. A fenced code block interrupts the
search for a closing delimiter.

To typeset the equation in a page that already loads KaTeX, run this after
inserting the rendered HTML into the page. Keystroke itself ships no typesetter.

```js
for (const block of document.querySelectorAll('.math-display')) {
  katex.render(block.textContent, block, { displayMode: true, throwOnError: false });
}
```

Inline math still uses single dollars. A number followed by whitespace and a
later dollar sign starting a new amount or expression stays literal, as in
`$5 and $6` or `Price $5, formula $x$`.

### Reference links and images

```md
Read [the guide][docs], [docs][] or [docs]. See ![diagram][fig].

[docs]: /guide "Getting started"
[fig]: <diagram.png> 'Overview'
```

Single-line definitions can appear before or after use. Labels ignore case,
leading and trailing whitespace, and repeated whitespace. The first definition
wins. Definitions outside fenced code are omitted from the output. Unresolved
references remain literal. Inline destinations take priority. Both inline and
reference destinations support optional double-quoted, single-quoted or
parenthesized titles and use the same link and image URL rules.

### Footnotes

```md
A claim[^source] and a second citation[^source].

[^source]: See **Appendix A**.
    This line continues the same note.
```

Notes are numbered by first use and appear at the end of the document.
Each citation gets its own return link. Continue a definition on immediately
following lines with four spaces or a tab. Inline Markdown works inside notes.
Labels follow the same normalization as reference links. The first definition
wins, unused notes stay hidden, and missing references remain literal.
The AST exposes used definitions in `DocumentNode.footnotes` in display order.

### Pipe tables

```md
Item | Quantity | Price
:--- | :------: | ----:
**Tea** | 2 | $4
Coffee \| decaf | 1 | $3
```

Outer pipes are optional. The delimiter row must match the header width.
Colons select left, center or right alignment. Cells support inline Markdown.
Escape a literal pipe with a backslash or put it in a code span. Body rows
need a pipe. Extra cells are ignored and missing cells are padded with empty
cells. To limit expansion, a table ends before a row that would bring its
total padding above 10,000 cells.

## Installing

The unscoped npm package `keystroke` belongs to a different project.
Install this project from GitHub using a release tag or a pinned commit:

```bash
bun add github:wwelden/Keystroke#2c4a43b604c352cb5f9c21c758f5460282bb28f9
```

The GitHub package name is
`keystroke`, so imports use `keystroke`, `keystroke/html` and `keystroke/latex`.
The built JavaScript and type declarations are committed in `dist/`, so a GitHub
install needs no build step and no `trustedDependencies` entry.

The package is ESM-only, has no runtime dependencies, and the core entry uses no
Node built-ins, so the same import works on the server, in the browser, and in
both Server and Client Components in Next.js (no `transpilePackages` needed).
Use `import`; `require('keystroke')` from CommonJS needs Node 20.19+ or 22.12+.

## Library usage

```ts
import { compile, parse, render, tokenize } from 'keystroke';

compile('# Hello **world**');
// '<h1>Hello <b>world</b></h1>\n'

// Or in two steps, keeping the AST around:
const ast = parse('- [x] done');  // DocumentNode
const html = render(ast);
```

| Export | Description |
| --- | --- |
| `compile(markdown)` | Markdown to HTML. Same as `render(parse(markdown))`. |
| `analyze(markdown)` | The AST and structured warnings from one parse. |
| `parse(markdown)` | Markdown to an AST rooted at a `DocumentNode`. |
| `render(node)` | Renders an AST node (usually the `DocumentNode`) to HTML. |
| `tokenize(markdown)` | The lexer's token stream, ending with one `EOF` token. |
| `Lexer`, `Parser`, `Renderer` | The pipeline classes, for custom wiring. |
| `Token`, `TokenType` | Lexer tokens. Every AST node's `type` is a `TokenType`. |
| `DocumentNode`, `Header1Node`, `BoldNode`, `LinkNode`, ... | AST node classes (all of `src/Ast.ts`), for `instanceof` checks. |
| `compileMarkdown` | Deprecated alias of `compile`. |

**v2 output change.** The default Markdown renderer displays raw tags and
entity spellings as literal text in prose and math. Write `&` to display an
ampersand. Replace inline HTML formatting with Markdown. Heading IDs can
change when a heading contains tags or entities. Links accept relative URLs,
HTTP(S) and mailto. Other schemes leave the label as text. Images accept
relative URLs and HTTP(S).

Custom renderer callbacks still return trusted HTML. Sanitize the final
output before inserting it into a page when using untrusted content.

### Paragraphs and line breaks

In v2, consecutive lines of top-level prose form a `ParagraphNode`. Its
children hold inline content and `NewlineNode` breaks with a `kind` of
`soft` or `hard`. A soft wrap produces a newline that browsers normally
collapse to a space. End a line with two or more spaces or one unescaped
backslash for a hard break. Blank lines and block elements end a paragraph.
The final line ending does not add a break.

```ts
compile('First\nline  \nnext\n\nSecond');
// '<p>First\nline<br>\nnext</p>\n<p>Second</p>\n'
```

For the v1 flat AST and a `<br>` for each prose newline, pass
`{ paragraphs: false }` to `compile`, `parse`, `analyze` or `parser.parse`.
Choose this when parsing. Rendering follows the tree structure. This option
keeps v2 HTML escaping enabled.

### Heading IDs, permalinks and a table of contents

Pass `{ headingIds: true }` to `compile` or `render` to add IDs. Use
`{ headingAnchors: true }` to include IDs and a labeled permalink after
each heading. Both options default to off.

`outline(ast)` returns a flat array of `{ level, label, target }` in document
order. The target is the ID without the leading `#`. Labels come from inline
text, including link labels and image descriptions. Tags and entity
spellings retain their literal text. IDs use lowercase NFC
Unicode, with punctuation and whitespace replaced by hyphens. Empty IDs
become `section`. Collisions get suffixes starting at `-2`. Footnote IDs are
reserved. The same rules apply on every render of the document.

This example fills a `<nav aria-label="Table of contents"><ol></ol></nav>`
and renders a trusted Markdown document into an `<article>`.

```js
import { outline, parse, render } from 'keystroke';

const ast = parse(markdown);
document.querySelector('article').innerHTML = render(ast, { headingAnchors: true });
const list = document.querySelector('nav ol');
for (const { level, label, target } of outline(ast, { minDepth: 2, maxDepth: 4 })) {
  const item = document.createElement('li');
  item.dataset.level = String(level);
  const link = document.createElement('a');
  link.href = '#' + target;
  link.textContent = label || target;
  item.append(link);
  list.append(item);
}
```

Depth limits are inclusive and default to 1 through 6. Filtering happens
after assigning IDs. Skipped levels stay as written, with no placeholder
entries. Custom heading renderers should delegate to `renderDefault()` to
keep the built-in IDs and permalinks.

### Custom HTML rendering

Pass `{ renderers }` to `compile` or `render` to customize one call. Keys match
the AST's `TokenType` values. TypeScript infers the node class from the key.

```ts
import { compile, type RendererOverrides } from 'keystroke';

const renderers: RendererOverrides = {
  BOLD: ({ renderChildren }) => `<strong>${renderChildren()}</strong>`,
  CODE_BLOCK: ({ node, renderDefault }) =>
    node.language === 'ts' ? `<figure>${renderDefault()}</figure>` : renderDefault(),
};

compile('**Important**', { renderers }); // <p><strong>Important</strong></p>
```

`renderChildren()` renders the current node's children, or the label of a link.
`renderDefault()` delegates only the current node to the built-in renderer.
Both keep descendant overrides active. Return an empty string to omit a node.

**Callbacks return trusted HTML.** Keystroke inserts the result verbatim.
Escape untrusted values and validate URLs if you build your own links.
Delegating to the default link renderer preserves its URL checks. Sanitize
the final output for untrusted input.

### Optional front matter

Pass `{ frontMatter: true }` to `parse`, `analyze`, `compile` or `tokenize`.
The first line must be exactly `---`. The next identical line closes the
block. Missing closers, later rules and documents parsed with the default
options keep their ordinary Markdown behavior.

```ts
import { parse, render } from 'keystroke';

const source = '---\n{"title":"Field notes"}\n---\n# Day one';
const ast = parse(source, { frontMatter: true });
const metadata = ast.frontMatter && JSON.parse(ast.frontMatter.raw);
const html = render(ast); // Only the heading
```

`ast.frontMatter.raw` preserves the original text between the delimiters,
including its line endings. Choose a decoder that matches your format, such
as `JSON.parse` for the example or your own YAML parser. Keystroke does no
decoding. The `range` covers the entire block, including delimiter lines.
Tokenization emits one `FRONT_MATTER` token. Body ranges and diagnostics
still refer to the original document.

### Source ranges

Markdown tokens and AST nodes from `tokenize` and `parse` carry a `range`.
The exported `SourceRange` has inclusive `start` and exclusive `end` positions
of type `SourcePosition`. Offsets start at zero. Lines and columns start at one.
Offsets and columns count UTF-16 code units, so a tab counts once and an emoji
such as 😀 counts twice. CRLF occupies two offsets and starts one new line.
Manually constructed nodes and tokens may omit the range.

```ts
const source = '😀 **hello**';
const range = parse(source).children[0].children[2].range!;
source.slice(range.start.offset, range.end.offset); // "**hello**"
```

Ranges include delimiters. A list starts at its first marker and includes nested
items. A fenced code block includes the closing line ending when present.
The document spans the whole input and EOF is empty at its end.

### Diagnostics

`analyze` returns an `AnalysisResult` with the same AST as `parse` and a
`Diagnostic[]` in source order. Each warning points to the opening delimiter.
Unmatched emphasis stays literal. An unclosed inline code span stops at the
line ending, so the following line still parses normally. Warnings do not
prevent rendering. The low-level `Parser.getErrors()` still returns strings.

```ts
import { analyze, render } from 'keystroke';

const { ast, diagnostics } = analyze('Title\n**unfinished');
for (const { severity, message, range } of diagnostics) {
  const { line, column } = range.start;
  console.warn(`${line}:${column} ${severity} ${message}`);
}
const html = render(ast);
```

### In a Next.js Client Component

```tsx
'use client';
import { useMemo, useState } from 'react';
import { compile } from 'keystroke';

export function Preview() {
  const [markdown, setMarkdown] = useState('# Hello');
  const html = useMemo(() => compile(markdown), [markdown]);
  return (
    <>
      <textarea value={markdown} onChange={e => setMarkdown(e.target.value)} />
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </>
  );
}
```

In a Server Component or route handler, call `compile` the same way.

### Choose a conversion at runtime

In v2, import `convert` from `keystroke/convert` to select a route per call.
The older GitHub commit pinned in the installation example predates this
entry point. Use a revision containing the v2 changes for these examples.

```ts
import { convert, type ConvertOptions } from 'keystroke/convert';

const route: ConvertOptions = { from: 'html', to: 'latex', bodyOnly: true };
convert('<b>Hello</b>', route); // '\\textbf{Hello}'
convert('\\textbf{Hello}', { from: 'latex', to: 'html', bodyOnly: true });
convert('# Hello', { from: 'markdown', to: 'html', options: { headingIds: true } });
```

| Route | Default output | Options |
| --- | --- | --- |
| Markdown → HTML | HTML fragment | `compile` options. Omit `bodyOnly` or set it to true. |
| Markdown → LaTeX | Standalone article | Set `bodyOnly: true` for a fragment or `options: { frontMatter: true }` to skip leading metadata. |
| HTML → Markdown | Editable Markdown | No options. |
| HTML → LaTeX | Full document | `htmlToLatex` options. For `bodyOnly: true`, omit preamble options. |
| LaTeX → Markdown | Editable Markdown | No options. |
| LaTeX → HTML | Full document | `latexToHtml` options. For `bodyOnly: true`, only `mathDelimiters` applies. |

Set `bodyOnly` alongside `from` and `to`. Omit `options` to keep the direct
converter’s default template. Passing even an empty options object invokes
its custom rendering path. Unsupported pairs throw a `TypeError`. Use the
direct imports below or the Markdown core to load only one pipeline.

### LaTeX to Markdown

```ts
import { convert } from 'keystroke/convert';

convert(String.raw`\section{Notes}A \textbf{bold} claim about \(x^2\).`, {
  from: 'latex', to: 'markdown',
});
// '# Notes\n\nA **bold** claim about $x^2$.'
```

For a complete document, import uses the first `document` environment and
discards the preamble and trailing material. Fragments work too. Section
commands become headings, blank lines separate paragraphs, and nested
emphasis, lists, `\href`, `\texttt`, `verbatim` and `lstlisting` become
Markdown. Link labels lose styling. Task labels return as literal text
and code fences omit language metadata.

Inline and display math accept dollar delimiters, `\(...\)`, `\[...\]`,
`equation` and `equation*`. Output uses dollars and omits equation numbering.
Treat math as trusted TeX before compiling a subsequent LaTeX export.
The parser does not expand macros. Unknown commands remain visible as
escaped text. Unsupported environments lose their wrappers and retain
readable contents. Comments outside code and math are discarded.

### HTML to Markdown

```ts
import { convert } from 'keystroke/convert';

convert('<h2>Notes</h2><p>A <strong>bold</strong> claim.</p>', {
  from: 'html', to: 'markdown',
});
// '## Notes\n\nA **bold** claim.'
```

Import preserves headings, paragraphs, emphasis, links, images, ordered and
unordered lists, and code. It decodes HTML entities, escapes literal Markdown
punctuation and turns `<br>` into a hard break. Ordinary HTML whitespace
collapses. Code keeps repeated spaces and preformatted blocks keep line
breaks. Code delimiters grow to accommodate embedded backticks.

Links keep their visible label and embedded images. Other styling inside a
link is flattened. Missing or unsupported destinations leave the label or
alt text. List items with multiple paragraphs become one line. Reversed
lists and per-item numbering are not preserved. Tables become text rows.
Unknown tags and underline styling drop out while their text remains.
Comments and the contents of scripts, styles and page titles are omitted.

### Markdown to LaTeX

```ts
import { convert } from 'keystroke/convert';

const source = '# Notes\n\nA **bold** claim and $x^2$.';
const article = convert(source, { from: 'markdown', to: 'latex' });
const fragment = convert(source, { from: 'markdown', to: 'latex', bodyOnly: true });
```

The converter walks the shared document tree directly. Standalone output
uses the `article` class with `amsmath` and `hyperref`. Load those packages
in the host document for fragments. **Only compile trusted input.** Prose
is escaped, but equations supply TeX source. Use valid TeX in math blocks.

- Headings map to sectioning commands. Levels five and six share
  `subparagraph`. Bold, emphasis, scripts, quotes and list nesting are retained.
  Lists beyond LaTeX’s depth limits flatten to text. Task items use text markers.
- Links retain HTTP(S), mailto and relative destinations. Other schemes keep
  the label. Images become alt text. Link titles and strike styling drop out.
- Code fences become verbatim blocks without highlighting. A literal
  `\end{verbatim}` in the code triggers escaped typewriter lines instead.
- Tables become rows of text separated by vertical bars. Footnote references
  keep their labels and omit definitions. Front matter is opt-in as above.

### HTML to LaTeX and LaTeX to HTML

The converters are separate entry points, so the core Markdown bundle doesn't
include them:

```ts
import { htmlToLatex, htmlToLatexBodyOnly } from 'keystroke/html';
import { latexToHtml, latexToHtmlBodyOnly } from 'keystroke/latex';

htmlToLatexBodyOnly('<p><b>bold</b></p>');  // '\\textbf{bold}'
latexToHtmlBodyOnly('\\textbf{bold}');      // '<strong>bold</strong>'
```

See [`src/html/README.md`](src/html/README.md) for the HTML to LaTeX options.

See the [shared document model](docs/document-model.md) for a mapping of
Markdown, HTML and LaTeX constructs and the limits of conversion.

## Command line

```bash
keystroke <file.md> [output-dir]      # once installed
bun src/bin.ts <file.md> [output-dir] # from this repository
```

The paths are relative to your current directory. `keystroke --help` prints usage. The HTML is written to
`<output-dir>/<name>.html`, or `output/<name>.html` in the current directory when
no output directory is given. For example, `bun src/bin.ts tests/test-files/file1.md`
from the repository root writes `output/file1.html`.

For pipelines, use `-` as the input to read UTF-8 Markdown from stdin, or
as the output to send a file’s HTML to stdout.

```bash
cat README.md | keystroke - > page.html
keystroke notes.md - | less
```

Both forms write only HTML to stdout. Errors go to stderr and return a
nonzero exit code. Stdin has no filename, so use shell redirection to
choose the output file.

## Testing

Tests are written in TypeScript and use Jest with ts-jest. The full suite covers
the Markdown parser and renderer, HTML-to-LaTeX conversion, and LaTeX-to-HTML
conversion, including lexers, tokens, AST nodes, parsers, and renderers.

To reproduce CI locally, use Node.js 24 and Bun 1.4.5:

```bash
bun install --frozen-lockfile
bun run build                  # typecheck and rebuild dist/
git status --porcelain -- dist # must be empty: CI fails on a stale dist/
bun run build:web
git diff --exit-code -- public/js/keystroke.js
bun run commonmark
bun run coverage
```

Bun imports the committed `package-lock.json` for the install. Keep that lockfile
in sync with `package.json` when changing dependencies (for example, with
`npm install`). Remove any locally generated `bun.lock` before reinstalling so Bun
continues to use `package-lock.json`; this project does not maintain `bun.lock`.

The [unit test workflow](.github/workflows/unit-tests.yml) checks both committed
builds and the CommonMark baseline, then runs Jest. Open `coverage/index.html`
for per-file results. GitHub Actions posts totals in the job summary and stores
the report as the `jest-coverage` artifact. Coverage is informational. Failing
tests still fail the job.

### Compatibility and generated inputs

Run `bun run build && bun run commonmark` to compare the built Markdown compiler
with the 652 examples in [CommonMark 0.31.2](https://spec.commonmark.org/0.31.2/).
The [unmodified examples](tests/commonmark/spec-0.31.2.json) come from
[spec.json](https://spec.commonmark.org/0.31.2/spec.json), © 2014–2016 John
MacFarlane, licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

The report separates exact matches from single-paragraph formatting variants
(`b`/`i` instead of
`strong`/`em`). The exact percentage excludes variants. CI checks example IDs,
so a new pass cannot hide a regression elsewhere. After reviewing changes, run
`bun run commonmark --update` and commit the [baseline](tests/commonmark/baseline.json)
to protect new passes. Bare HTTP(S) autolinks intentionally differ from CommonMark example 611.
Escaping raw HTML intentionally changes examples 168, 613, 614, 617, 623 and
627–630. Escaping apostrophes changes the spelling of example 650.
Math and checklists have separate Jest tests.

The [property tests](tests/properties.test.ts) run 150 generated inputs per
pipeline, with a 500 ms watchdog per case. On failure fast-check prints the
seed, path and minimized counterexample. Replay using the reported values and
the failing pipeline name, for example
`FC_SEED=1200 FC_PATH=0 bun run test --runInBand tests/properties.test.ts -t Markdown`.

### Benchmarks

Run `bun run build && bun run benchmark` on each revision with the same Node
version, machine and workload. Compare median time per call and throughput
for each row across several runs. The [initial measurements](scripts/benchmark.md)
are a local reference only. The command times the built compilers, excluding
file I/O, browser updates and fixture construction.

## Architecture

The parser follows a traditional compiler architecture:

1. **Lexer** (`src/Lexer.ts`): Tokenizes markdown input
2. **Parser** (`src/Parser.ts`): Builds an Abstract Syntax Tree (AST)
3. **AST** (`src/Ast.ts`): Node types representing markdown elements
4. **Renderer** (`src/Renderer.ts`): Converts AST to HTML output

Entry points:

- `src/index.ts`: the library (`keystroke`). It must not import Node built-ins
  such as `fs` or `path`; `tests/library.test.ts` checks this.
- `src/html/index.ts` and `src/latex/index.ts`: the `keystroke/html` and
  `keystroke/latex` converters.
- `src/cli.ts` and `src/bin.ts`: the command-line tool (Node only).
- `src/web.ts`: the playground bundle (`public/js/keystroke.js`).

Relative imports in `src/` end in `.js` (for example `./Lexer.js`) so the emitted
ES modules run in Node; TypeScript, Bun and Jest map them to the `.ts` sources.

## Development

```bash
# Install dependencies
bun install --frozen-lockfile

# Run tests
bun run test

# Typecheck and build the library to dist/
bun run build

# Build the browser playground (public/js/keystroke.js)
bun run build:web

# Compile a Markdown file to output/<name>.html
bun src/bin.ts path/to/notes.md
```

`dist/` is committed so GitHub installs work without running a build. Run
`bun run build` and commit `dist/` together with any change to `src/`; CI fails
when the committed `dist/` doesn't match a fresh build. For changes affecting
the playground compiler, rebuild and commit `public/js/keystroke.js` with Bun 1.4.5.

## Releasing

Run `bun run release:plan` to preview the next version and release notes.
See the [release guide](docs/releases.md) for the review process, npm
permissions, dry run and recovery steps.
