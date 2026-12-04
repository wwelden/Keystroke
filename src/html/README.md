# HTML to LaTeX Converter

Converter originally ported from the Go `keystroke/html` package. Converts HTML to LaTeX with a
hand-written lexer and parser (no DOM, no runtime dependencies), so it runs in the
browser as well as in Node.

## Architecture

1. **Lexer** (`Lexer.ts`): tokenizes HTML input
2. **Parser** (`Parser.ts`): builds an abstract syntax tree (AST)
3. **AST** (`Ast.ts`): HTML elements as tree nodes, each able to render itself to LaTeX
4. **Renderer** (`Renderer.ts`): turns a document AST into LaTeX output (preamble, body-only, options)

## Supported HTML Elements

### Headers
- `<h1>` → `\section{}`
- `<h2>` → `\subsection{}`
- `<h3>` → `\subsubsection{}`
- `<h4>` → `\paragraph{}`
- `<h5>`, `<h6>` → `\subparagraph{}`

### Text Formatting
- `<strong>`, `<b>` → `\textbf{}`
- `<em>`, `<i>` → `\textit{}`
- `<u>` → `\underline{}`
- `<s>` → `\sout{}`
- `<sup>` → `\textsuperscript{}`
- `<sub>` → `\textsubscript{}`

### Lists
- `<ul>` → `\begin{itemize}...\end{itemize}`
- `<ol>` → `\begin{enumerate}...\end{enumerate}`
- `<li>` → `\item`

An ordered list keeps its numbering: `<ol start="5">`, `<ol reversed>` and
`<li value="8">` put `\setcounter{enumi}{4}` (the number minus one) before the
items they renumber, using the counter of the list's nesting level (`enumi` to
`enumiv`). A number that level cannot print is not set, so that item follows
on from the one before it: the second and fourth levels are lettered (1 to
26), and the third is a roman numeral (1 to 100000). `latexToHtml` reads the
same `\setcounter` lines back as `start` and `value`.

### Code
- `<code>` → `\texttt{}`
- `<pre>` → `\begin{lstlisting}...\end{lstlisting}`

### Other Elements
- `<p>` → paragraph breaks
- `<a>` → `\href{url}{text}`
- `<blockquote>` → `\begin{quote}...\end{quote}`
- `<br>` → `\\`. In a table cell the cell's lines are stacked in a nested `tabular`; where there is no line to end (the start of a paragraph, after a heading or other block) it is dropped
- `<hr>` → `\hrule`

### Tables
- `<table>` → `\begin{tabular}...\end{tabular}`
- `<tr>` → table rows with `&` separators
- `<td>`, `<th>` → table cells (headers are bold)

## Usage

```ts
import { htmlToLatex, htmlToLatexBodyOnly, parseHtml, Converter } from "keystroke/html";

const latex = htmlToLatex(`<h1>Title</h1><p>This is <strong>bold</strong> text.</p>`);

// Without document preamble
const body = htmlToLatexBodyOnly(html);

// With custom options
const custom = htmlToLatex(html, {
    includeDocumentClass: true,
    includePackages: true,
    documentClass: "report",
    customPackages: ["amsmath", "amssymb"],
});

// Reusable converter instance
const converter = new Converter();
const result = converter.convert(html);

// AST plus parser errors
const { document, errors } = parseHtml(html);
```

### Quick Conversion Functions

```ts
h1ToSection("Chapter Title");      // \section{Chapter Title}
boldToTextbf("Important");         // \textbf{Important}
italicToTextit("Emphasis");        // \textit{Emphasis}
codeToTexttt("variable");          // \texttt{variable}
linkToHref("url", "text");         // \href{url}{text}
```

## LaTeX Packages Required

```latex
\usepackage[utf8]{inputenc}  % For UTF-8 support
\usepackage{ulem}            % For strikethrough (\sout)
\usepackage{hyperref}        % For links (\href)
\usepackage{listings}        % For code blocks
\usepackage{booktabs}        % For tables
\usepackage{array}           % For tables
```

## Notes

- HTML entities (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`, `&nbsp;`) are decoded.
- Special LaTeX characters in text are escaped, except inside `<pre>`: a listing gets the
  plain text of everything in it (`<pre><code>a_b</code></pre>` → `a_b`), since
  `lstlisting` prints its body verbatim. Code containing `\end{lstlisting}` gets its
  backslash through an `escapeinside` escape, so the listing doesn't end early.
- The parser is forgiving of malformed HTML: unclosed and mismatched tags convert without
  throwing. Deep nesting is the exception: a couple of thousand nested `<b>` tags (in Node;
  the depth varies by tag and engine) overflow the call stack and throw the engine's stack
  overflow error (a `RangeError` in Node and Chrome), until a depth cap lands (#108). Catch
  errors when converting HTML you don't control.
- Table columns default to left-aligned (`l`).
- Code blocks take a language from `class="language-xxx"` on `<pre>`, or else on the
  `<code>` that is its only content (`<pre><code class="language-go">`). The language is
  passed to `listings` only when `listings` (as of 1.8d, 2020) defines it (`go`,
  `python`, `bash`, …), or under its `listings` name for a few common aliases (`py`,
  `shell`, `cpp`); any other (`javascript`, `ts`, `rust`) is left out, since it would
  stop the LaTeX compile. That includes a language you define in your own preamble.
- Text keeps its spaces: whitespace runs collapse to one space, except inside `<pre>`.
- Tags with no LaTeX mapping (`<div>`, `<span>`, `<thead>`, `<tbody>`, `<img>`, unknown
  tags, comments) are dropped and their content kept.
- Ported from the Go `keystroke/html` package, but byte-for-byte parity was intentionally
  dropped (#24): the Go version lost spaces between words, sibling list items, table
  rows and cells, and words after inline tags. See `tests/html/GoParity.test.ts` for
  real outputs.
