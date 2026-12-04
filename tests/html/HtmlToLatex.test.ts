import {
  htmlToLatex,
  htmlToLatexBodyOnly,
  htmlToLatexWithOptions,
  parseHtml,
  Converter,
  DocumentNode,
  h1ToSection,
  h2ToSubsection,
  h3ToSubsubsection,
  boldToTextbf,
  italicToTextit,
  codeToTexttt,
  linkToHref,
} from '../../src/html';
import { latexToHtml } from '../../src/latex';

describe('htmlToLatex', () => {
  it('converts a header', () => {
    expect(htmlToLatexBodyOnly('<h1>Test Title</h1>')).toContain('\\section{');
  });

  it('converts a paragraph', () => {
    const result = htmlToLatexBodyOnly('<p>This is a test paragraph.</p>');
    expect(result).toContain('This');
    expect(result).toContain('test');
    expect(result).toContain('paragraph');
  });

  it('converts bold text', () => {
    expect(htmlToLatexBodyOnly('<strong>Bold text</strong>')).toContain('\\textbf{');
  });

  it('converts italic text', () => {
    expect(htmlToLatexBodyOnly('<em>Italic text</em>')).toContain('\\textit{');
  });

  it('converts inline code', () => {
    expect(htmlToLatexBodyOnly('<code>code snippet</code>')).toContain('\\texttt{');
  });

  it('converts a link', () => {
    expect(htmlToLatexBodyOnly('<a href="https://example.com">Link text</a>')).toContain('\\href{');
    expect(htmlToLatexBodyOnly("<a href='https://example.com'>Link</a>")).toContain('\\href{https://example.com}{Link}');
  });

  it.each(["don't edit", 'a 5" screen'])('ends a comment with a quote at the first > (%s)', comment => {
    expect(htmlToLatexBodyOnly(`<!-- ${comment} --><h1>Title</h1>`)).toContain('\\section{Title}');
  });

  it('decodes character references in a link destination', () => {
    expect(htmlToLatexBodyOnly('<a href="/search?a=1&amp;b=2">Go</a>')).toBe('\\href{/search?a=1&b=2}{Go}');
  });

  it.each(["'", '"'])('keeps a link after a quoted > attribute (%s)', quote => {
    expect(htmlToLatexBodyOnly(`<a title=${quote}1 > 0${quote} href=${quote}https://example.com${quote}>Link</a>`))
      .toBe('\\href{https://example.com}{Link}');
  });

  it('converts a list', () => {
    const result = htmlToLatexBodyOnly('<ul><li>Item 1</li><li>Item 2</li></ul>');
    expect(result).toContain('\\begin{itemize}');
    expect(result).toContain('\\item');
  });

  it('converts a complex document', () => {
    const result = htmlToLatex(`
		<h1>Title</h1>
		<p>This is a <strong>bold</strong> and <em>italic</em> text.</p>
		<ul>
			<li>First item</li>
			<li>Second item</li>
		</ul>
		<p>Visit <a href="https://example.com">our site</a>.</p>
	`);

    expect(result).toContain('\\documentclass{');
    expect(result).toContain('\\begin{document}');
    expect(result).toContain('\\end{document}');
    expect(result).toContain('\\section{');
    expect(result).toContain('\\textbf{');
    expect(result).toContain('\\textit{');
  });

  it('uses render options when they are passed', () => {
    const input = '<h1>Title</h1>';
    const options = { includeDocumentClass: true, documentClass: 'report' };
    expect(htmlToLatex(input, options)).toBe(htmlToLatexWithOptions(input, options));
    expect(htmlToLatex(input, options)).toContain('\\documentclass{report}');
  });

  it.each([
    [h1ToSection, 'Test', '\\section{Test}'],
    [h2ToSubsection, 'Test', '\\subsection{Test}'],
    [h3ToSubsubsection, 'Test', '\\subsubsection{Test}'],
    [boldToTextbf, 'Bold', '\\textbf{Bold}'],
    [italicToTextit, 'Italic', '\\textit{Italic}'],
    [codeToTexttt, 'code', '\\texttt{code}'],
  ])('quick conversion %#', (fn, input, expected) => {
    expect(fn(input)).toBe(expected);
  });

  it('linkToHref', () => {
    expect(linkToHref('https://example.com', 'Example')).toBe('\\href{https://example.com}{Example}');
  });

  it('Converter converts body only', () => {
    const converter = new Converter();
    const result = converter.convertBodyOnly('<h1>Test</h1><p>Content</p>');
    expect(result).toContain('\\section{');
    expect(result).toContain('Content');
  });

  it('Converter round-trips through the AST', () => {
    const converter = new Converter();
    const input = '<h1>Test</h1><p>Content</p>';
    expect(converter.renderAST(converter.convertToAST(input))).toBe(converter.convert(input));
  });

  it('parseHtml returns a document even for malformed input', () => {
    const { document, errors } = parseHtml('<h1>Unclosed tag');
    expect(document).toBeInstanceOf(DocumentNode);
    expect(Array.isArray(errors)).toBe(true);
  });
});

// Regression tests for #24: conversion used to drop spaces, sibling elements and
// words after inline tags.
describe('htmlToLatexBodyOnly preserves content', () => {
  it.each([
    ['<p>Hello world</p>', 'Hello world'],
    ['<p>a <b>b</b> c d</p>', 'a \\textbf{b} c d'],
    ['<ul><li>A</li><li>B</li><li>C</li></ul>', '\\begin{itemize}\n\\item A\n\\item B\n\\item C\n\\end{itemize}'],
    [
      '<table><tr><td>1</td><td>2</td></tr><tr><td>3</td><td>4</td></tr></table>',
      '\\begin{tabular}{ll}\n\\toprule\n1 & 2 \\\\\n\\midrule\n3 & 4 \\\\\n\\bottomrule\n\\end{tabular}',
    ],
    ['<p>one\n   two\tthree</p>', 'one two three'],
    ['<p>a <span>b</span> c</p>', 'a b c'],
    ['<p>x<!-- note -->y</p>', 'xy'],
    ['<p>x<!-- a > b -->y</p>', 'xy'],
    ['<p>1 < 2 and more</p><p>next</p>', '1 \\textless{} 2 and more\n\n\nnext'],
    ['<p>a&nbsp;b</p>', 'a\u00A0b'],
    ['<p>AT&T rocks</p>', 'AT\\&T rocks'],
    ['<p>AT&T &amp; B</p>', 'AT\\&T \\& B'],
    ['<p>&&amp;</p>', '\\&\\&'],
    ['<p>&lt;/p&gt; after</p>', '\\textless{}/p\\textgreater{} after'],
  ])('%j -> %j', (input, expected) => {
    expect(htmlToLatexBodyOnly(input)).toBe(expected);
  });

  // #131: a raw < > or | in text prints as ¡ ¿ — under pdfLaTeX's default OT1
  // font encoding, so text gets the commands, which print right in any engine
  it.each([
    ['<p>1 &lt; 2 &gt; 0</p>', '1 \\textless{} 2 \\textgreater{} 0'],
    ['<p>a | b</p>', 'a \\textbar{} b'],
    ['<p>a&#124;b &#60;c&#62;</p>', 'a\\textbar{}b \\textless{}c\\textgreater{}'],
    ['<p>{&lt;} \\&gt;</p>', '\\{\\textless{}\\} \\textbackslash \\textgreater{}'],
    ['<h2>a < b</h2>', '\\subsection{a \\textless{} b}'],
    ['<p><b>x &gt; y</b> | <i>z</i></p>', '\\textbf{x \\textgreater{} y} \\textbar{} \\textit{z}'],
    ['<ul><li>a &lt; b</li></ul>', '\\begin{itemize}\n\\item a \\textless{} b\n\\end{itemize}'],
    ['<a href="x">a &gt; b</a>', '\\href{x}{a \\textgreater{} b}'],
    [
      '<table><tr><th>a|b</th><td>&lt;c&gt;</td></tr></table>',
      '\\begin{tabular}{ll}\n\\toprule\n\\textbf{a\\textbar{}b} & \\textless{}c\\textgreater{} \\\\\n\\midrule\n\\bottomrule\n\\end{tabular}',
    ],
  ])('writes < > | in text as LaTeX commands: %j', (input, expected) => {
    expect(htmlToLatexBodyOnly(input)).toBe(expected);
  });

  // Typewriter fonts have < > | in every encoding, so inline code already
  // printed them right; the commands would swap in glyphs from the math fonts
  it.each([
    ['<p><code>a | b &lt; c &gt; d</code></p>', '\\texttt{a | b < c > d}'],
    ['<p><code>x <b>&lt; y</b></code></p>', '\\texttt{x \\textbf{< y}}'],
    ['<p>a &lt; <code>b &lt; c</code> &lt; d</p>', 'a \\textless{} \\texttt{b < c} \\textless{} d'],
    ['<p><code>50% {a_b} &lt;</code></p>', '\\texttt{50\\% \\{a\\_b\\} <}'],
  ])('keeps < > | as written in inline code: %j', (input, expected) => {
    expect(htmlToLatexBodyOnly(input)).toBe(expected);
  });

  it('keeps < > | as written where LaTeX reads them verbatim', () => {
    expect(htmlToLatexBodyOnly('<pre>if (a &lt; b || c &gt; d) {}</pre>')).toBe(
      '\\begin{lstlisting}\nif (a < b || c > d) {}\n\\end{lstlisting}',
    );
    expect(htmlToLatexBodyOnly('<pre><code>a | b</code> &lt;T&gt;</pre>')).toBe(
      '\\begin{lstlisting}\na | b <T>\n\\end{lstlisting}',
    );
    expect(htmlToLatexBodyOnly('<a href="https://example.com/?q=a|b&lt;c&gt;">x</a>')).toBe(
      '\\href{https://example.com/?q=a|b<c>}{x}',
    );
  });

  it('keeps whitespace inside <pre>', () => {
    expect(htmlToLatexBodyOnly('<pre>a\n  b</pre>')).toBe('\\begin{lstlisting}\na\n  b\n\\end{lstlisting}');
  });

  it('keeps escaped closing-tag text inside <pre>', () => {
    expect(htmlToLatexBodyOnly('<pre>&lt;/div&gt;\nnext line</pre>')).toBe(
      '\\begin{lstlisting}\n</div>\nnext line\n\\end{lstlisting}',
    );
  });

  it.each([
    ['<pre><code>file_name</code></pre>', 'file_name'],
    ['<pre><code>if (a && b) { x = y % 2; } # ~^\\</code></pre>', 'if (a && b) { x = y % 2; } # ~^\\'],
    ['<pre>a <b>bold</b> <a href="x">link</a><br>next</pre>', 'a bold link\nnext'],
  ])('copies <pre> descendant text verbatim: %j', (input, code) => {
    expect(htmlToLatexBodyOnly(input)).toBe('\\begin{lstlisting}\n' + code + '\n\\end{lstlisting}');
  });

  it('keeps \\end{lstlisting} in <pre> code from closing the listing', () => {
    expect(htmlToLatexBodyOnly('<pre>before\n\\end{lstlisting}\nafter</pre>')).toBe(
      '\\begin{lstlisting}[escapeinside={(*@}{@*)}]\nbefore\n(*@\\textbackslash{}@*)end{lstlisting}\nafter\n\\end{lstlisting}',
    );
  });

  it('picks an escape delimiter that does not appear in the code', () => {
    expect(htmlToLatexBodyOnly('<pre class="language-tex">(*@ (*@@ \\end{lstlisting}</pre>')).toBe(
      '\\begin{lstlisting}[language=tex,escapeinside={(*@@@}{@*)}]\n(*@ (*@@ (*@@@\\textbackslash{}@*)end{lstlisting}\n\\end{lstlisting}',
    );
  });

  it('renders a caption and stray table text above the tabular', () => {
    expect(htmlToLatexBodyOnly('<table><caption>Report</caption><tr><td>A</td></tr><tr>loose<td>B</td></tr></table>')).toBe(
      'Report\nloose\n\\begin{tabular}{l}\n\\toprule\nA \\\\\n\\midrule\nB \\\\\n\\bottomrule\n\\end{tabular}',
    );
  });

  it('keeps nested lists and the items after them', () => {
    expect(htmlToLatexBodyOnly('<ul><li>A<ul><li>a1</li><li>a2</li></ul></li><li>B</li></ul>')).toBe(
      '\\begin{itemize}\n\\item A\\begin{itemize}\n\\item a1\n\\item a2\n\\end{itemize}\n\n\\item B\n\\end{itemize}',
    );
  });

  it('reads rows through <thead> and <tbody>', () => {
    expect(
      htmlToLatexBodyOnly('<table><thead><tr><th>H</th><th>I</th></tr></thead><tbody><tr><td>1</td><td>2</td></tr></tbody></table>'),
    ).toBe('\\begin{tabular}{ll}\n\\toprule\n\\textbf{H} & \\textbf{I} \\\\\n\\midrule\n1 & 2 \\\\\n\\bottomrule\n\\end{tabular}');
  });

  it('sizes the tabular to its widest row', () => {
    expect(htmlToLatexBodyOnly('<table><tr><td>1</td></tr><tr><td>2</td><td>3</td></tr></table>')).toContain(
      '\\begin{tabular}{ll}',
    );
  });

  it('leaves a mismatched closing tag for the enclosing element', () => {
    expect(htmlToLatexBodyOnly('<ul><li>a<b>b</li><li>c</li></ul>')).toBe(
      '\\begin{itemize}\n\\item a\\textbf{b}\n\\item c\n\\end{itemize}',
    );
  });
});

describe('htmlToLatexBodyOnly with malformed HTML', () => {
  it('skips a stray closing tag instead of closing the enclosing elements', () => {
    expect(htmlToLatexBodyOnly('<ul><li>a</b> b</li><li>c</li></ul>')).toBe(
      '\\begin{itemize}\n\\item a b\n\\item c\n\\end{itemize}',
    );
  });

  it('ends a list item at the next <li> when its end tag is omitted', () => {
    expect(htmlToLatexBodyOnly('<ul><li>Alpha<li>Beta</ul>')).toBe(
      '\\begin{itemize}\n\\item Alpha\n\\item Beta\n\\end{itemize}',
    );
  });

  it('closes open formatting when an omitted </li> is implied', () => {
    expect(htmlToLatexBodyOnly('<ol><li><b>A<li>B</ol>')).toBe(
      '\\begin{enumerate}\n\\item \\textbf{A}\n\\item B\n\\end{enumerate}',
    );
  });

  it('ends nested items with omitted end tags at their own list', () => {
    expect(htmlToLatexBodyOnly('<ul><li>A<ul><li>a1<li>a2</ul><li>B</ul>')).toBe(
      '\\begin{itemize}\n\\item A\\begin{itemize}\n\\item a1\n\\item a2\n\\end{itemize}\n\n\\item B\n\\end{itemize}',
    );
  });

  it('does not end a list item at an <li> inside a table cell', () => {
    expect(htmlToLatexBodyOnly('<ul><li><table><tr><td>x<li>y</td></tr></table>z</li></ul>')).toContain(
      '\\end{tabular}\nz',
    );
  });

  it('puts content outside <li> into a list item', () => {
    expect(htmlToLatexBodyOnly('<ul>stray<li>a</li></ul>')).toBe(
      '\\begin{itemize}\n\\item stray\n\\item a\n\\end{itemize}',
    );
  });
});

// #119: <script>, <style> and <title> hold code and the page name, not document text
describe('htmlToLatexBodyOnly skips script, style and title content', () => {
  it('drops <style> and <script> content', () => {
    expect(htmlToLatexBodyOnly('<style>body{color:red}</style><script>alert(1)</script><p>hi</p>')).toBe('hi');
  });

  it('converts a latexToHtml page back without its CSS or title', () => {
    expect(htmlToLatexBodyOnly(latexToHtml('\\section{Hi}'))).toBe('\\section{Hi}');
  });

  it('keeps an entity-escaped <script> inside <pre>', () => {
    expect(htmlToLatexBodyOnly('<pre>&lt;script&gt;alert(1)&lt;/script&gt;</pre>')).toBe(
      '\\begin{lstlisting}\n<script>alert(1)</script>\n\\end{lstlisting}',
    );
  });

  it('drops <title> and the rest of the head', () => {
    expect(
      htmlToLatexBodyOnly(
        '<html><head><meta charset="utf-8"><title>My page</title><link rel="stylesheet" href="a.css"></head>' +
          '<body><p>hi</p></body></html>',
      ),
    ).toBe('hi');
  });

  it('does not read tags inside the skipped content as tags', () => {
    expect(htmlToLatexBodyOnly('<script>if (a < b) document.write("<p>no</p>")</script><p>hi</p>')).toBe('hi');
    expect(htmlToLatexBodyOnly('<title>The <script> tag</title><p>hi</p>')).toBe('hi');
    expect(htmlToLatexBodyOnly('<style>a > b { content: "</p>" }</style><p>hi</p>')).toBe('hi');
  });

  it('matches the closing tag case-insensitively, with attributes and spacing', () => {
    expect(htmlToLatexBodyOnly('<SCRIPT type="text/javascript">alert(1)</Script\n><p>hi</p>')).toBe('hi');
    expect(htmlToLatexBodyOnly('<Style media="print">p{}</STYLE ><p>hi</p>')).toBe('hi');
  });

  it('does not end the content at a longer tag name', () => {
    expect(htmlToLatexBodyOnly('<script>a</scripts>b</script><p>hi</p>')).toBe('hi');
  });

  it('keeps the rest of the document when the closing tag is missing', () => {
    expect(htmlToLatexBodyOnly('<p>The <title> element names the page</p><p>second</p>')).toBe(
      htmlToLatexBodyOnly('<p>The <x> element names the page</p><p>second</p>'),
    );
    expect(htmlToLatexBodyOnly('<p>Use <style> for CSS.</p><h1>Next</h1>')).toBe('Use  for CSS.\n\n\\section{Next}');
    expect(htmlToLatexBodyOnly('<style>a{}</style><p>one</p><style>b{}<p>two</p>')).toContain('two');
  });

  it('skips the content inside a paragraph, list and table too', () => {
    expect(htmlToLatexBodyOnly('<p>a<script>x()</script>b</p>')).toBe('ab');
    expect(htmlToLatexBodyOnly('<ul><script>x()</script><li>a</li></ul>')).toBe(
      '\\begin{itemize}\n\\item a\n\\end{itemize}',
    );
    expect(htmlToLatexBodyOnly('<table><style>td{}</style><tr><td>1</td></tr></table>')).toBe(
      htmlToLatexBodyOnly('<table><tr><td>1</td></tr></table>'),
    );
  });

  it('keeps the content of elements whose names only start with script, style or title', () => {
    expect(htmlToLatexBodyOnly('<style-guide>kept</style-guide><p>hi</p>')).toBe('kept\n\nhi');
    expect(htmlToLatexBodyOnly('<titlebar>kept</titlebar>')).toBe('kept');
    expect(htmlToLatexBodyOnly('<s>struck</s>')).toBe('\\sout{struck}');
  });

  it('treats a self-closing <script/> as empty', () => {
    expect(htmlToLatexBodyOnly('<script src="a.js"/><p>hi</p></script>')).toBe('hi');
  });

  it('keeps text after a comment or escaped text that mentions the tags', () => {
    expect(htmlToLatexBodyOnly('<!-- <script> --><p>hi</p>')).toBe('hi');
    expect(htmlToLatexBodyOnly('<p>a &lt;style&gt; b &lt;/style&gt; c</p>')).toBe('a \\textless{}style\\textgreater{} b \\textless{}/style\\textgreater{} c');
  });
});
