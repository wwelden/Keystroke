import {
  htmlToLatex,
  htmlToLatexBodyOnly,
  htmlToLatexWithOptions,
  parseHtml,
  Converter,
  Renderer,
  DocumentNode,
  TextNode,
  BreakNode,
  h1ToSection,
  h2ToSubsection,
  h3ToSubsubsection,
  boldToTextbf,
  italicToTextit,
  codeToTexttt,
  linkToHref,
} from '../../src/html';
import type { Node } from '../../src/html';
import { latexToHtml } from '../../src/latex';
import { compile } from '../../src';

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

  // Regression tests for #129: <ol start> and <li value> were dropped, so every
  // ordered list was numbered from 1.
  it('numbers an ordered list from its start and an item from its value', () => {
    expect(htmlToLatexBodyOnly('<ol start="5"><li>a</li><li value="8">b</li></ol>')).toBe(
      '\\begin{enumerate}\n\\setcounter{enumi}{4}\n\\item a\n\\setcounter{enumi}{7}\n\\item b\n\\end{enumerate}',
    );
    // An item's value wins over the list's start, and the items after it follow on
    expect(htmlToLatexBodyOnly('<ol start="5"><li value="2">a</li><li>b</li></ol>')).toBe(
      '\\begin{enumerate}\n\\setcounter{enumi}{1}\n\\item a\n\\item b\n\\end{enumerate}',
    );
    expect(htmlToLatexBodyOnly("<OL START='0'><li>a<li VALUE=-2>b</OL>")).toBe(
      '\\begin{enumerate}\n\\setcounter{enumi}{-1}\n\\item a\n\\setcounter{enumi}{-3}\n\\item b\n\\end{enumerate}',
    );
  });

  it('leaves an ordered list that counts from 1 as it was', () => {
    const plain = '\\begin{enumerate}\n\\item a\n\\item b\n\\end{enumerate}';
    expect(htmlToLatexBodyOnly('<ol><li>a</li><li>b</li></ol>')).toBe(plain);
    expect(htmlToLatexBodyOnly('<ol start="1"><li>a</li><li value="2">b</li></ol>')).toBe(plain);
  });

  it('sets the counter of a nested ordered list at its own level', () => {
    expect(htmlToLatexBodyOnly('<ol><li>a<ol start="3"><li>b</li></ol></li><li value="7">c</li></ol>')).toBe(
      '\\begin{enumerate}\n\\item a\\begin{enumerate}\n\\setcounter{enumii}{2}\n\\item b\n\\end{enumerate}\n\n'
        + '\\setcounter{enumi}{6}\n\\item c\n\\end{enumerate}',
    );
    const levels = '<ol start="2"><li><ol start="2"><li><ol start="2"><li><ol start="2"><li>d</li></ol></li></ol></li></ol></li></ol>';
    const counters = htmlToLatexBodyOnly(levels).match(/\\setcounter\{\w+\}\{1\}/g);
    expect(counters).toEqual(
      ['enumi', 'enumii', 'enumiii', 'enumiv'].map(counter => '\\setcounter{' + counter + '}{1}'),
    );
    // LaTeX has no fifth level to set, so a list that deep is left as it was
    const fifth = (list: string) => htmlToLatexBodyOnly('<ol><li><ol><li><ol><li><ol><li>' + list + '</li></ol></li></ol></li></ol></li></ol>');
    expect(fifth('<ol start="2"><li>e</li><li value="9">f</li></ol>')).toBe(fifth('<ol><li>e</li><li>f</li></ol>'));
    expect(fifth('<ol><li>e</li><li>f</li></ol>')).toContain('\\begin{enumerate}\n\\item e\n\\item f\n\\end{enumerate}');
    // An unordered list is not an enumerate level
    expect(htmlToLatexBodyOnly('<ul><li><ol start="3"><li>b</li></ol></li></ul>')).toContain('\\setcounter{enumi}{2}');
    expect(htmlToLatexBodyOnly('<ol><li><ul><li><ol start="3"><li>b</li></ol></li></ul></li></ol>'))
      .toContain('\\setcounter{enumii}{2}');
  });

  it('ignores start and value in an unordered list', () => {
    expect(htmlToLatexBodyOnly('<ul start="5"><li>a</li><li value="8">b</li></ul>')).toBe(
      '\\begin{itemize}\n\\item a\n\\item b\n\\end{itemize}',
    );
  });

  it('reads a start or value as a browser does, up to the first character that is not a digit', () => {
    for (const [attr, number] of [['5abc', 5], ['3.5', 3], ['7.', 7], [' +4 ', 4], ['9e2', 9], ['5}\\input{x', 5], ['-2x', -2]] as const) {
      expect(htmlToLatexBodyOnly(`<ol start="${attr}"><li>a</li><li>b</li></ol>`)).toBe(
        `\\begin{enumerate}\n\\setcounter{enumi}{${number - 1}}\n\\item a\n\\item b\n\\end{enumerate}`,
      );
      expect(htmlToLatexBodyOnly(`<ol><li>a</li><li value="${attr}">b</li></ol>`)).toBe(
        `\\begin{enumerate}\n\\item a\n\\setcounter{enumi}{${number - 1}}\n\\item b\n\\end{enumerate}`,
      );
    }
  });

  it('ignores a start or value that is not an integer', () => {
    const plain = '\\begin{enumerate}\n\\item a\n\\item b\n\\end{enumerate}';
    for (const invalid of ['', 'abc', 'x5', '.5', '--5', '+', '- 5', 'Infinity']) {
      expect(htmlToLatexBodyOnly(`<ol start="${invalid}"><li>a</li><li>b</li></ol>`)).toBe(plain);
      expect(htmlToLatexBodyOnly(`<ol><li>a</li><li value="${invalid}">b</li></ol>`)).toBe(plain);
    }
    expect(htmlToLatexBodyOnly('<ol start><li>a</li><li value>b</li></ol>')).toBe(plain);
    // An invalid value falls back to the list's own numbering, not to 1
    expect(htmlToLatexBodyOnly('<ol start="5"><li value="x">a</li><li>b</li></ol>')).toBe(
      '\\begin{enumerate}\n\\setcounter{enumi}{4}\n\\item a\n\\item b\n\\end{enumerate}',
    );
  });

  it('gives the start of a list to its first <li>, not to content before it', () => {
    expect(htmlToLatexBodyOnly('<ol start="5"><p>x</p><li>a</li><li>b</li></ol>')).toBe(
      '\\begin{enumerate}\n\\setcounter{enumi}{3}\n\\item \nx\n\n\\item a\n\\item b\n\\end{enumerate}',
    );
    // Without a start the list is numbered as it always was
    expect(htmlToLatexBodyOnly('<ol>x<li>a</li></ol>')).toBe('\\begin{enumerate}\n\\item x\n\\item a\n\\end{enumerate}');
  });

  it('counts a reversed list down', () => {
    const counted = (...numbers: number[]) => '\\begin{enumerate}\n'
      + numbers.map((number, i) => `\\setcounter{enumi}{${number - 1}}\n\\item ${'abc'[i]}\n`).join('')
      + '\\end{enumerate}';
    expect(htmlToLatexBodyOnly('<ol reversed><li>a</li><li>b</li><li>c</li></ol>')).toBe(counted(3, 2, 1));
    expect(htmlToLatexBodyOnly('<ol reversed start="10"><li>a</li><li>b</li><li>c</li></ol>')).toBe(counted(10, 9, 8));
    expect(htmlToLatexBodyOnly('<ol REVERSED="reversed"><li>a</li><li value="7">b</li><li>c</li></ol>')).toBe(counted(3, 7, 6));
    // A list of one counts down from 1, which is where LaTeX starts anyway
    expect(htmlToLatexBodyOnly('<ol reversed><li>a</li></ol>')).toBe('\\begin{enumerate}\n\\item a\n\\end{enumerate}');
    expect(htmlToLatexBodyOnly('<ul reversed><li>a</li><li>b</li></ul>')).toBe(
      '\\begin{itemize}\n\\item a\n\\item b\n\\end{itemize}',
    );
  });

  // Limits checked by compiling with tectonic: a letter stops LaTeX with
  // "Counter too large" below 0 or past z, a roman numeral a million long runs
  // the engine out of memory, and 0 or less prints as an empty label.
  it('does not set a number the level cannot print', () => {
    const nested = (list: string) => htmlToLatexBodyOnly('<ol><li>a' + list + '</li></ol>');
    const counters = (latex: string) => latex.match(/\\setcounter\{\w+\}\{-?\d+\}/g) ?? [];
    // The second level is lettered
    expect(counters(nested('<ol start="26"><li>z</li></ol>'))).toEqual(['\\setcounter{enumii}{25}']);
    expect(counters(nested('<ol start="0"><li>b</li></ol>'))).toEqual([]);
    expect(counters(nested('<ol start="27"><li>b</li><li>c</li></ol>'))).toEqual([]);
    expect(counters(nested('<ol start="-1"><li>b</li><li>c</li></ol>'))).toEqual([]);
    expect(counters(nested('<ol><li>b</li><li value="40">c</li><li value="5">d</li></ol>')))
      .toEqual(['\\setcounter{enumii}{4}']);
    // An item whose number can be printed after them still gets it
    expect(nested('<ol start="-1"><li>b</li><li>c</li><li>d</li><li>e</li></ol>')).toContain(
      '\\item b\n\\item c\n\\setcounter{enumii}{0}\n\\item d\n\\item e\n',
    );
    // Items before the first one that cannot be printed keep their numbers; it starts again at 1
    expect(nested('<ol start="25"><li>y</li><li>z</li><li>b</li><li>c</li></ol>')).toContain(
      '\\setcounter{enumii}{24}\n\\item y\n\\item z\n\\setcounter{enumii}{0}\n\\item b\n\\item c\n',
    );
    // A list that start, reversed or value numbers starts again at 1 even when none of its
    // numbers so far could be printed: 53 lettered items count down from 53, so the first
    // 26 are a to z, the 27th starts again at a, and the last 26 are z down to a
    const long = nested('<ol reversed>' + Array.from({ length: 53 }, (_, i) => `<li>i${i + 1}</li>`).join('') + '</ol>');
    expect(long).toContain('\\begin{enumerate}\n\\item i1\n\\item i2\n');
    expect(long).toContain('\\item i26\n\\setcounter{enumii}{0}\n\\item i27\n\\setcounter{enumii}{25}\n\\item i28\n');
    expect(long).toContain('\\setcounter{enumii}{0}\n\\item i53\n');
    // A list without start or value is left alone, even one too long for its level
    expect(counters(nested('<ol>' + '<li>x</li>'.repeat(27) + '</ol>'))).toEqual([]);
    // The third level is a roman numeral, the fourth a capital letter
    const third = (list: string) => nested('<ol><li>b' + list + '</li></ol>');
    expect(counters(third('<ol start="4000"><li>c</li></ol>'))).toEqual(['\\setcounter{enumiii}{3999}']);
    expect(counters(third('<ol start="0"><li>c</li></ol>'))).toEqual([]);
    expect(counters(third('<ol start="100001"><li>c</li></ol>'))).toEqual([]);
    expect(counters(third('<ol><li>c<ol start="27"><li>d</li></ol></li></ol>'))).toEqual([]);
    // The first level is a number, up to what a TeX counter holds
    expect(counters(htmlToLatexBodyOnly('<ol start="2147483647"><li>a</li><li>b</li></ol>')))
      .toEqual(['\\setcounter{enumi}{2147483646}', '\\setcounter{enumi}{0}']);
    expect(counters(htmlToLatexBodyOnly('<ol start="-2147483646"><li>a</li></ol>')))
      .toEqual(['\\setcounter{enumi}{-2147483647}']);
    expect(counters(htmlToLatexBodyOnly('<ol start="-2147483647"><li>a</li></ol>'))).toEqual([]);
    expect(counters(htmlToLatexBodyOnly('<ol start="99999999999999999999"><li>a</li></ol>'))).toEqual([]);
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

  it.each([
    ['<pre><code class="language-python">print(1)</code></pre>', 'python'],
    ['<pre class="highlight"><code class="hljs language-go">print(1)</code></pre>', 'go'],
    ['<pre>\n<code class="language-python">print(1)</code></pre>', 'python'],
    ['<pre class="language-go"><code class="language-python">print(1)</code></pre>', 'go'],
  ])('takes the listing language from a sole <code> child when <pre> has none: %s', (input, language) => {
    expect(htmlToLatexBodyOnly(input)).toContain('\\begin{lstlisting}[language=' + language + ']\n');
  });

  it('takes no listing language from a <code> that is only part of the <pre>', () => {
    expect(htmlToLatexBodyOnly('<pre><code class="language-python">a</code> or <code class="language-go">b</code></pre>')).toBe(
      '\\begin{lstlisting}\na or b\n\\end{lstlisting}',
    );
    expect(htmlToLatexBodyOnly('<pre>$ <code class="language-python">a</code></pre>')).toBe(
      '\\begin{lstlisting}\n$ a\n\\end{lstlisting}',
    );
  });

  // listings stops the compile with "Couldn't load requested language" for these
  it.each([
    '<pre class="language-javascript">x</pre>',
    '<pre class="language-ts">x</pre>',
    '<pre><code class="language-ts">x</code></pre>',
    '<pre><code class="language-javascript">x</code></pre>',
    '<pre><code class="language-rust">x</code></pre>',
    '<pre class="language-lua">x</pre>',
    '<pre class="language-constructor">x</pre>',
    '<pre class="language-__proto__">x</pre>',
    '<pre class="language-go,escapeinside={(*}{*)}">x</pre>',
  ])('omits a language listings does not define: %s', input => {
    expect(htmlToLatexBodyOnly(input)).toBe('\\begin{lstlisting}\nx\n\\end{lstlisting}');
  });

  it.each([
    ['go', 'go'],
    ['Python', 'Python'],
    ['PYTHON', 'PYTHON'],
    ['sh', 'sh'],
    ['c++', 'c++'],
    ['py', 'Python'],
    ['PY', 'Python'],
    ['shell', 'bash'],
    ['cpp', 'C++'],
  ])('passes language-%s to listings as %s', (cls, language) => {
    expect(htmlToLatexBodyOnly(`<pre><code class="language-${cls}">x</code></pre>`)).toBe(
      '\\begin{lstlisting}[language=' + language + ']\nx\n\\end{lstlisting}',
    );
  });

  it('ignores the language class of inline code', () => {
    expect(htmlToLatexBodyOnly('<p>Run <code class="language-ts">x</code></p>')).toBe('Run \\texttt{x}');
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

  // #132: '\0' is the lexer's end-of-input mark, so a NUL in the source used
  // to end the document there.
  it('keeps the text after a NUL character, dropping the NUL', () => {
    expect(htmlToLatexBodyOnly('<p>before\0after</p>')).toBe('beforeafter');
    expect(htmlToLatexBodyOnly('<p>a\0</p><p>b\0\0c</p>\0<p>d</p>')).toBe('a\n\n\nbc\n\n\nd');
    expect(htmlToLatexBodyOnly('\0<p>x</p>')).toBe('x');
    expect(htmlToLatexBodyOnly('\0')).toBe('');
  });

  it('keeps the text after a NUL inside a tag, a comment, <pre> or <style>', () => {
    expect(htmlToLatexBodyOnly('<p><a href="u\0v">link</a> after</p>')).toBe('\\href{uv}{link} after');
    expect(htmlToLatexBodyOnly('<p>x<!-- a\0b -->y</p>')).toBe('xy');
    expect(htmlToLatexBodyOnly('<pre>a\0b\nc</pre>')).toBe('\\begin{lstlisting}\nab\nc\n\\end{lstlisting}');
    expect(htmlToLatexBodyOnly('<style>p{}\0</style><p>shown</p>')).toBe('shown');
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

  // Regression tests for #115: every <br> became \\, which ends the row inside a
  // table cell and stops LaTeX ("There's no line here to end") where no line
  // precedes it, as after the heading in the Markdown compiler's own output.
  describe('line breaks', () => {
    it('keeps a table cell with a line break in one cell', () => {
      expect(htmlToLatexBodyOnly('<table><tr><td>A<br>B</td><td>C</td></tr></table>')).toBe(
        '\\begin{tabular}{ll}\n\\toprule\n\\begin{tabular}[t]{@{}l@{}}A\\\\B\\end{tabular} & C \\\\\n\\midrule\n\\bottomrule\n\\end{tabular}',
      );
    });

    it.each([
      ['<th>H<br>h</th>', '\\textbf{\\begin{tabular}[t]{@{}l@{}}H\\\\h\\end{tabular}}'],
      ['<td>a<br>b<br>c</td>', '\\begin{tabular}[t]{@{}l@{}}a\\\\b\\\\c\\end{tabular}'],
      ['<td><b>a</b><br>x &amp; y</td>', '\\begin{tabular}[t]{@{}l@{}}\\textbf{a}\\\\x \\& y\\end{tabular}'],
      ['<td>a<br></td>', '\\begin{tabular}[t]{@{}l@{}}a\\\\\\end{tabular}'],
      ['<td><br>b</td>', '\\begin{tabular}[t]{@{}l@{}}\\\\b\\end{tabular}'],
    ])('stacks the lines of the cell %j', (cell, expected) => {
      expect(htmlToLatexBodyOnly('<table><tr>' + cell + '</tr></table>')).toBe(
        '\\begin{tabular}{l}\n\\toprule\n' + expected + ' \\\\\n\\midrule\n\\bottomrule\n\\end{tabular}',
      );
    });

    it('drops the <br> legacy Markdown emits after a heading', () => {
      const html = compile('# Title\n\nSome text.\n', { paragraphs: false });
      expect(htmlToLatex(html)).not.toMatch(/\\section\{Title\}\s*\\\\/);
      expect(htmlToLatexBodyOnly(html)).toBe('\\section{Title}\n Some text.\n\\\\');
    });

    it('drops the second <br> legacy Markdown emits between paragraphs', () => {
      expect(htmlToLatexBodyOnly(compile('para one\n\npara two\n', { paragraphs: false }))).toBe('para one\n\\\\\n\n para two\n\\\\');
    });

    it.each([
      ['<p><br></p><p>x</p>', 'x'],
      ['<p> <br>x</p>', 'x'],
      ['<p><br><br>x</p>', 'x'],
      ['<br>x', 'x'],
      ['<p>x</p><br>y', 'x\n\ny'],
      ['<h2>T</h2><br>x', '\\subsection{T}\nx'],
      ['<hr><br>x', '\\hrule\n\nx'],
      ['<ul><li>a</li></ul><br>x', '\\begin{itemize}\n\\item a\n\\end{itemize}\n\nx'],
      ['<pre>a</pre><br>x', '\\begin{lstlisting}\na\n\\end{lstlisting}\n\nx'],
      ['<table><tr><td>A</td></tr></table><br>x', '\\begin{tabular}{l}\n\\toprule\nA \\\\\n\\midrule\n\\bottomrule\n\\end{tabular}\n\nx'],
      ['a<br><br><br>b', 'a\n\\\\\n\nb'],
      ['<ul><li><br>x</li></ul>', '\\begin{itemize}\n\\item x\n\\end{itemize}'],
      ['<ul><li>a<ul><li>b</li></ul><br>c</li></ul>', '\\begin{itemize}\n\\item a\\begin{itemize}\n\\item b\n\\end{itemize}\nc\n\\end{itemize}'],
      ['<blockquote><br>x</blockquote>', '\\begin{quote}\nx\n\\end{quote}'],
      ['<blockquote><p>a</p><p><br></p><p>b</p></blockquote>', '\\begin{quote}\n\na\n\nb\n\n\\end{quote}'],
      ['<ul><li><p>a</p><p><br>b</p></li></ul>', '\\begin{itemize}\n\\item \na\n\nb\n\n\\end{itemize}'],
      ['<ul><li>a<br><p><br>b</p></li></ul>', '\\begin{itemize}\n\\item a\\\\\n\nb\n\n\\end{itemize}'],
    ])('drops a <br> with no line to end: %j', (input, expected) => {
      expect(htmlToLatexBodyOnly(input)).toBe(expected);
    });

    it.each([
      ['<p>a<br>b</p>', 'a\\\\\nb'],
      ['<p>a<br><br>b</p>', 'a\\\\\n\\\\\nb'],
      ['<p>a<b><br>b</b></p>', 'a\\textbf{\\\\\nb}'],
      ['<p><b>a</b> <br>b</p>', '\\textbf{a} \\\\\nb'],
      ['<p>a</p><p>&nbsp;<br>x</p>', 'a\n\n\n\u00A0\\\\\nx'],
      ['<ul><li>a<br>b</li></ul>', '\\begin{itemize}\n\\item a\\\\\nb\n\\end{itemize}'],
      ['<ul><li><p>a</p><br>b</li></ul>', '\\begin{itemize}\n\\item \na\n\\\\\nb\n\\end{itemize}'],
      ['<blockquote>a<br>b</blockquote>', '\\begin{quote}\na\\\\\nb\n\\end{quote}'],
      ['<ul><li>first<p><br></p>second</li></ul>', '\\begin{itemize}\n\\item first\n\\\\\n\nsecond\n\\end{itemize}'],
      ['<ul><li>a<p><br>b</p></li></ul>', '\\begin{itemize}\n\\item a\n\\\\\nb\n\n\\end{itemize}'],
      ['<blockquote>a<p><br>b</p></blockquote>', '\\begin{quote}\na\n\\\\\nb\n\n\\end{quote}'],
      ['a<br>b', 'a\n\\\\\n\nb'],
    ])('keeps a <br> that ends a line: %j', (input, expected) => {
      expect(htmlToLatexBodyOnly(input)).toBe(expected);
    });

    it('drops a <br> with no line to end on every document render path', () => {
      const { document } = parseHtml('<h1>T</h1><br>x<br><br>y');
      const body = '\\section{T}\nx\n\\\\\n\ny\n';
      expect(document.renderLaTeX()).toContain('\\begin{document}\n\n' + body + '\\end{document}');
      expect(htmlToLatex('<h1>T</h1><br>x<br><br>y')).toContain('\\begin{document}\n\n' + body + '\\end{document}');
      expect(htmlToLatexWithOptions('<h1>T</h1><br>x<br><br>y', {})).toBe(body);
      expect(new Renderer().renderWithCustomPreamble(document, '\\documentclass{book}')).toBe(
        '\\documentclass{book}\n\\begin{document}\n\n' + body + '\\end{document}',
      );
    });

    it('still renders a missing document child as nothing', () => {
      const document = new DocumentNode([new TextNode('a'), null as unknown as Node, new BreakNode(), new TextNode('b')]);
      expect(new Renderer().renderBodyOnly(document)).toBe('a\n\nb');
    });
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

  // Regression tests for #116: </td>, </th> and </tr> are optional in HTML, but
  // the next <td>/<tr> used to be dropped, leaving the whole table in one cell.
  it.each([
    ['<table><tr><td>A<td>B<tr><td>C<td>D</table>', 'A & B \\\\\n\\midrule\nC & D \\\\'],
    ['<table><tr><td>A</td><td>B</td><tr><td>C</td><td>D</td></table>', 'A & B \\\\\n\\midrule\nC & D \\\\'],
    [
      '<table><thead><tr><th>H<th>I<tbody><tr><td>1<td>2</table>',
      '\\textbf{H} & \\textbf{I} \\\\\n\\midrule\n1 & 2 \\\\',
    ],
    ['<table>\n<tr>\n<td>A\n<td>B\n<tr>\n<td>C\n<td>D\n</table>', 'A  & B  \\\\\n\\midrule\nC  & D  \\\\'],
    // The open <b> and list end with their cell, so each row still has two cells
    [
      '<table><tr><td><b>A<td><ul><li>B<tr><td>C<td>D</table>',
      '\\textbf{A} & \\begin{itemize}\n\\item B\n\\end{itemize}\n \\\\\n\\midrule\nC & D \\\\',
    ],
  ])('ends a cell or row at the next <td>, <th> or <tr> when its end tag is omitted: %j', (input, rows) => {
    expect(htmlToLatexBodyOnly(input)).toBe(
      '\\begin{tabular}{ll}\n\\toprule\n' + rows + '\n\\bottomrule\n\\end{tabular}',
    );
  });

  it("does not end the outer cell at a nested table's <td>", () => {
    const inner = '\\begin{tabular}{ll}\n\\toprule\nx & y \\\\\n\\midrule\n\\bottomrule\n\\end{tabular}\n';
    expect(htmlToLatexBodyOnly('<table><tr><td>A<table><tr><td>x<td>y</table>z<td>B</table>')).toBe(
      '\\begin{tabular}{ll}\n\\toprule\nA' + inner + 'z & B \\\\\n\\midrule\n\\bottomrule\n\\end{tabular}',
    );
  });

  it('does not end a cell at a <td> or <tr> that is directly inside a nested table', () => {
    // Neither tag has a cell or row of the inner table to end, so the outer cell
    // stays open. The inner table has no cells: only its stray text is left.
    expect(htmlToLatexBodyOnly('<table><tr><td>A<table><td>x<tr></table>z<td>B</table>')).toBe(
      '\\begin{tabular}{ll}\n\\toprule\nAx\nz & B \\\\\n\\midrule\n\\bottomrule\n\\end{tabular}',
    );
  });

  it('skips a <td> or <tr> outside a table as before', () => {
    expect(htmlToLatexBodyOnly('<p>a<td>b<tr>c</p>')).toBe('abc');
    expect(htmlToLatexBodyOnly('<ul><li>a<td>b<tr>c<li>d</ul>')).toBe(
      '\\begin{itemize}\n\\item abc\n\\item d\n\\end{itemize}',
    );
  });

  it.each([
    ['<table><tr></tr></table>', ''],
    ['<table><tr><tr></table>', ''],
    ['<table><caption>Report</caption><tr>loose</tr></table>', 'Report\nloose'],
  ])('emits no tabular for a table without cells: %j', (input, expected) => {
    const latex = htmlToLatexBodyOnly(input);
    expect(latex).not.toContain('\\begin{tabular}');
    expect(latex).toBe(expected);
  });

  // A <tr> that ends an empty row, or that nothing follows, leaves a row without
  // cells; like a browser, the tabular shows nothing for it
  it.each([
    ['<table><tr><tr><td>A<td>B<tr><td>C<td>D</table>', ''],
    ['<table><tr><td>A<td>B<tr><td>C<td>D<tr></table>', ''],
    ['<table><tr></tr><tr><td>A</td><td>B</td></tr><tr>loose</tr><tr><td>C</td><td>D</td></tr></table>', 'loose\n'],
  ])('leaves a row without cells out of the tabular: %j', (input, stray) => {
    expect(htmlToLatexBodyOnly(input)).toBe(
      stray + '\\begin{tabular}{ll}\n\\toprule\nA & B \\\\\n\\midrule\nC & D \\\\\n\\bottomrule\n\\end{tabular}',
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

// #130: a tag name runs to whitespace, '/' or '>', so <a-widget> is not <a>
describe('htmlToLatexBodyOnly with elements whose names start with a known tag', () => {
  it('keeps only the text of hyphenated custom elements', () => {
    expect(htmlToLatexBodyOnly('<a-widget>Beta</a-widget>')).toBe('Beta');
    expect(htmlToLatexBodyOnly('<b-btn>Click</b-btn>')).toBe('Click');
    expect(htmlToLatexBodyOnly('<p-x>Text</p-x>')).toBe('Text');
  });

  it.each(['p-x', 'h1-big', 'br-x', 'hr-x', 'sup-x', 'code-view', 'i:con', 'u.x'])(
    'does not convert <%s> as the known tag',
    name => {
      expect(htmlToLatexBodyOnly(`<p>one <${name}>two</${name}> three</p>`)).toBe('one two three');
    },
  );

  it('ignores the attributes of a custom element, and a self-closing one', () => {
    expect(htmlToLatexBodyOnly('<a-widget href="https://example.com">Beta</a-widget>')).toBe('Beta');
    expect(htmlToLatexBodyOnly('<b-icon name="x"/>Click')).toBe('Click');
    expect(htmlToLatexBodyOnly('<b-btn title="a > b">Click</b-btn>')).toBe('Click');
  });

  it('keeps formatting inside a custom element', () => {
    expect(htmlToLatexBodyOnly('<p><b-btn><b>Click</b> me</b-btn></p>')).toBe('\\textbf{Click} me');
  });

  it('keeps the rest of the document when an attribute is glued to the tag name', () => {
    expect(htmlToLatexBodyOnly('<p\u00A0class="a b">one</p><p>two</p>')).toBe('one\n\ntwo');
    expect(htmlToLatexBodyOnly('<p>x <a\u00A0href="https://example.com">L</a> y</p>')).toBe('x L y');
  });

  it('leaves <br/>, comments and known tags alone', () => {
    expect(htmlToLatexBodyOnly('x<br/>y')).toBe(htmlToLatexBodyOnly('x<br>y'));
    expect(htmlToLatexBodyOnly('x<br />y')).toBe(htmlToLatexBodyOnly('x<br>y'));
    expect(htmlToLatexBodyOnly('<!-- <a-widget> -->t')).toBe('t');
    expect(htmlToLatexBodyOnly('<a href="https://example.com">L</a>')).toBe('\\href{https://example.com}{L}');
    expect(htmlToLatexBodyOnly('<a\nhref="https://example.com">L</a\n>')).toBe('\\href{https://example.com}{L}');
    expect(htmlToLatexBodyOnly('<B class="x">Click</B >')).toBe('\\textbf{Click}');
  });
});
