# Shared conversion model

The [internal model](../src/convert/model.ts) represents the common structure
of parsed documents. The [Markdown](../src/convert/markdown.ts),
[HTML](../src/convert/html.ts) and [LaTeX](../src/convert/latex.ts) adapters
take an existing document AST and build a new tree. Existing renderers still
use their native ASTs. The package exports and public node classes are unchanged.

| Shared structure | Markdown | HTML | LaTeX |
| --- | --- | --- | --- |
| Heading | ATX levels 1–6 | h1–h6 | Section through subparagraph, levels 1–5. Titles are strings. |
| Paragraph | Top-level prose | p and loose text | Paragraph nodes and loose text inside or outside the document environment |
| Break | Soft wrap or hard break | br is hard | Explicit line break is hard |
| Inline formatting | Bold, italic, strike, superscript, subscript | b/strong, i/em, s, sup, sub, u | textbf, textit, sout, textsuperscript, textsubscript, underline |
| Link | Resolved destination, label and optional title | Anchor URL and children | href destination and children |
| List and item | Ordered start, nested lists and task state | ol start, ul and li | enumerate start, itemize and item |
| Quote and rule | Blockquote and horizontal rule | blockquote and hr | quote and hrule |
| Code | Inline code or fence with language | code or literal pre descendants | texttt, verbatim or lstlisting |
| Table | Rows, header and data cells | tr, th and td | tabular rows and cells with the parser's header flags |
| Math | Inline operands or display body | Dollar signs remain literal text | Inline and display math bodies |

## Normalization and limits

Adjacent text tokens merge. Loose top-level inline runs form paragraphs,
and whitespace alone between blocks drops out. Nested formatting stays
structured. Text, URLs, code and math are data. Each output writer must
apply its own escaping and URL policy.

- Keep the original AST for source positions, exact spelling, front matter,
  footnote definitions, HTML attributes, table alignment, LaTeX comments,
  preamble and listing options. The shared tree is a projection for conversion.
- Markdown images keep their alt text and URL. A footnote reference becomes
  literal label text. HTML import for Markdown retains images, link titles and
  whitespace between inline elements. The default HTML parser omits images
  for compatibility with the LaTeX converter. The adapters cannot recover discarded input.
- Markdown inline math reconstructs script markers with `^` and `_`.
  Display math and code preserve the bodies supplied by each parser,
  including any trailing newlines. The adapters do not evaluate formulas.
- Unmapped native nodes use `unsupported` with a name and their children or
  content. Writers can retain the children as a fallback. Unknown syntax
  already parsed as text remains text.

[Shared fixtures](../tests/shared-document.test.ts) compare semantic trees
and verify that adapting a document leaves its original rendering intact.
