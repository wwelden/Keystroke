import {
    latexToHtml,
    latexToHtmlBodyOnly,
    latexToHtmlWithOptions,
    latexToHtmlWithMathJax,
    parseLatex,
    Converter,
    CommandNode,
    sectionToH1,
    subsectionToH2,
    subsubsectionToH3,
    textbfToStrong,
    textitToEm,
    textttToCode,
    hrefToLink,
    defaultOptions,
    minimalOptions,
    academicOptions,
    EnvironmentNode,
    SectionNode,
    MathNode,
    Lexer,
} from '../../src/latex';
import { htmlToLatexBodyOnly } from '../../src/html';

describe('latex public API', () => {
    it('renders a starred section as a heading with its title (#68)', () => {
        expect(latexToHtmlBodyOnly('\\section*{Introduction}')).toBe('<h1>Introduction</h1>');
    });

    it('latexToHtml produces a full document', () => {
        const result = latexToHtml('\\section{Test Title}');
        expect(result).toContain('<!DOCTYPE html>');
        expect(result).toContain('<h1>');
    });

    it('latexToHtmlBodyOnly omits the wrapper', () => {
        const result = latexToHtmlBodyOnly('\\section{Test Title}');
        expect(result).not.toContain('<!DOCTYPE html>');
        expect(result).toContain('<h1>');
    });

    it('converts text formatting', () => {
        const result = latexToHtmlBodyOnly('\\textbf{bold} and \\textit{italic}');
        expect(result).toContain('<strong>bold</strong>');
        expect(result).toContain('<em>italic</em>');
    });

    it('converts lists', () => {
        const result = latexToHtmlBodyOnly('\\begin{itemize}\\item First\\item Second\\end{itemize}');
        expect(result).toContain('<ul>');
        expect(result).toContain('<li>');
    });

    it('converts math', () => {
        const result = latexToHtmlBodyOnly('$E = mc^2$ and $$\\sum_{i=1}^{n} i$$');
        expect(result).toContain('math-inline');
        expect(result).toContain('math-display');
    });

    it('converts links', () => {
        const result = latexToHtmlBodyOnly('\\href{https://example.com}{Link text}');
        expect(result).toContain('<a href="https://example.com">');
        expect(result).toContain('Link text');
    });

    it('latexToHtmlWithOptions applies options', () => {
        const options = defaultOptions();
        options.title = 'Custom Title';
        options.language = 'fr';
        const result = latexToHtmlWithOptions('\\section{Test}', options);
        expect(result).toContain('<title>Custom Title</title>');
        expect(result).toContain('lang="fr"');
    });

    it('latexToHtml(input, options) matches latexToHtmlWithOptions', () => {
        const options = academicOptions('Paper');
        expect(latexToHtml('\\section{Test}', options)).toBe(latexToHtmlWithOptions('\\section{Test}', options));
    });

    it('latexToHtmlWithMathJax includes MathJax', () => {
        const result = latexToHtmlWithMathJax('$E = mc^2$');
        for (const part of ['MathJax', '<script', 'inlineMath', 'displayMath']) {
            expect(result).toContain(part);
        }
    });

    describe('Converter', () => {
        it('constructs with a renderer', () => {
            const converter = new Converter();
            expect(converter).toBeDefined();
            expect(converter['renderer']).toBeDefined();
        });

        it('convert', () => {
            const result = new Converter().convert('\\section{Test}');
            expect(result).toContain('<!DOCTYPE html>');
            expect(result).toContain('<h1>Test</h1>');
        });

        it('convertBodyOnly', () => {
            const result = new Converter().convertBodyOnly('\\textbf{bold text}');
            expect(result).not.toContain('<!DOCTYPE html>');
            expect(result).toContain('<strong>bold text</strong>');
        });

        it('convertWithOptions', () => {
            const result = new Converter().convertWithOptions('\\section{Test}', minimalOptions());
            expect(result).not.toContain('<!DOCTYPE html>');
            expect(result).toContain('<h1>Test</h1>');
        });

        it('convertWithMathJax', () => {
            const result = new Converter().convertWithMathJax('$$\\sum_{i=1}^{n} i$$');
            expect(result).toContain('MathJax');
            expect(result).toContain(String.raw`<div class="math-display">\[\sum_{i=1}^{n} i\]</div>`);
        });

        it('convertToAST', () => {
            const doc = new Converter().convertToAST('\\section{Test} Content');
            expect(doc).toBeDefined();
            expect(doc.children.length).toBeGreaterThan(0);
        });

        it('renderAST', () => {
            const converter = new Converter();
            const result = converter.renderAST(converter.convertToAST('\\section{Test}'));
            expect(result).toContain('<!DOCTYPE html>');
            expect(result).toContain('<h1>Test</h1>');
        });
    });

    it('parseLatex returns document and errors', () => {
        const { document, errors } = parseLatex('\\section{Valid} \\invalidcommand{test}');
        expect(document).toBeDefined();
        expect(Array.isArray(errors)).toBe(true);
    });

    it.each([
        [sectionToH1, 'Test Title', '<h1>Test Title</h1>'],
        [subsectionToH2, 'Test Subtitle', '<h2>Test Subtitle</h2>'],
        [subsubsectionToH3, 'Test Subsubtitle', '<h3>Test Subsubtitle</h3>'],
        [textbfToStrong, 'Bold Text', '<strong>Bold Text</strong>'],
        [textitToEm, 'Italic Text', '<em>Italic Text</em>'],
        [textttToCode, 'code text', '<code>code text</code>'],
    ])('quick helper %p(%j)', (fn, input, expected) => {
        expect(fn(input)).toBe(expected);
    });

    it('hrefToLink', () => {
        expect(hrefToLink('https://example.com', 'Example')).toBe('<a href="https://example.com">Example</a>');
    });

    // Faithful to Go: the quick helpers trim/collapse newlines but do NOT escape
    // HTML (Go's latek.htmlEscape delegates to Renderer.CleanOutput).
    it('quick helpers do not HTML-escape (Go behavior)', () => {
        expect(textbfToStrong('  <b>&\n\n\n</b>  ')).toBe('<strong><b>&\n\n</b></strong>');
    });

    it('defaultOptions', () => {
        const options = defaultOptions();
        expect(options.includeDoctype).toBe(true);
        expect(options.includeStyle).toBe(true);
        expect(options.title).toBe('LaTeX Document');
        expect(options.language).toBe('en');
        expect(options.bodyOnly).toBe(false);
    });

    it('defaultOptions returns a fresh object each call', () => {
        const a = defaultOptions();
        a.title = 'changed';
        expect(defaultOptions().title).toBe('LaTeX Document');
    });

    it('minimalOptions', () => {
        const options = minimalOptions();
        expect(options.includeDoctype).toBe(false);
        expect(options.includeStyle).toBe(false);
        expect(options.bodyOnly).toBe(true);
    });

    it('academicOptions', () => {
        const options = academicOptions('Research Paper');
        expect(options.includeDoctype).toBe(true);
        expect(options.includeStyle).toBe(true);
        expect(options.title).toBe('Research Paper');
        expect(options.language).toBe('en');
        expect(options.customCSS).toContain('theorem');
        expect(options.customCSS).toContain('proof');
    });

    it('converts a complex document', () => {
        const input = `
		\\section{Introduction}

		This document demonstrates the \\textbf{LaTeX to HTML} converter.

		\\subsection{Features}

		The converter supports:

		\\begin{itemize}
		\\item Text formatting like \\textit{italic} and \\textbf{bold}
		\\item Mathematical expressions: $E = mc^2$
		\\item Code blocks: \\texttt{func main()}
		\\item Links: \\href{https://golang.org}{Go Language}
		\\end{itemize}

		\\subsection{Mathematics}

		Display math:
		$$\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}$$

		Inline math: $\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$
	`;
        const result = latexToHtml(input);
        expect(result).toContain('<!DOCTYPE html>');
        expect(result).toContain('<h1>Introduction</h1>');
        expect(result).toContain('<h2>Features</h2>');
        expect(result).toContain('<strong>LaTeX to HTML</strong>');
        expect(result).toContain('<em>italic</em>');
        expect(result).toContain('<ul>');
        expect(result).toContain('<li>');
        expect(result).toContain('<code>func main()</code>');
        expect(result).toContain('<a href="https://golang.org">Go Language</a>');
        expect(result).toContain('math-inline');
        expect(result).toContain('math-display');
    });
});

// Not part of the Go suite. Exact body output and parse errors for a spread of
// inputs. These started as output captured from the Go implementation
// (keystroke/latek); cases where Go was wrong (dropped inter-word spaces, every
// \item after the first rendered outside <li>, \textbf[opt]{x} losing its
// argument, lstlisting losing content) now expect the correct output (#25).
describe('body output', () => {
    const cases: Array<[string, string, string[]]> = [
        ["", "", []],
        ["Hello World", "Hello World", []],
        ["\\section{Introduction}", "<h1>Introduction</h1>", []],
        ["\\section{Hello World} text after", "<h1>Hello World</h1>\ntext after", []],
        ["\\section{First}\\subsection{Second}", "<h1>First</h1>\n<h2>Second</h2>", []],
        ["\\textbf{bold} and \\textit{italic}", "<strong>bold</strong> and <em>italic</em>", []],
        ["\\textbf[opt]{bold} after", "<strong>bold</strong> after", []],
        ["\\textbf{a \\textit{b} c}", "<strong>a <em>b</em> c</strong>", []], // deviation: Go leaves nested commands literal (#35)
        ["\\begin{itemize}\\item First\\item Second\\end{itemize}", "<ul>\n<li>First</li>\n<li>Second</li>\n</ul>", []],
        ["\\begin{enumerate}\n\\item One two\n\\item Three\n\\end{enumerate} after", "<ol>\n<li>One two</li>\n<li>Three</li>\n</ol>\nafter", []],
        ["\\begin{itemize}\\item A \\begin{enumerate}\\item B\\end{enumerate}\\item C\\end{itemize}", "<ul>\n<li>A<ol>\n<li>B</li>\n</ol>\n</li>\n<li>C</li>\n</ul>", []],
        ["\\begin{quote}Quoted text\\end{quote}", "<blockquote>\nQuoted text</blockquote>", []],
        ["\\begin{lstlisting}[language=go]\nfunc main() {}\n\\end{lstlisting}", "<pre><code class=\"language-go\">func main() {}</code></pre>", []],
        ["\\begin{lstlisting}\ncode here\n\\end{lstlisting}", "<pre><code>code here</code></pre>", []],
        ["\\begin{tabular}{ll}Cell1 & Cell2 \\\\ Cell3 & Cell4 \\\\\\end{tabular}", "<table>\n<tr><td>Cell1</td><td>Cell2</td></tr>\n<tr><td>Cell3</td><td>Cell4</td></tr>\n</table>", []],
        ["\\begin{tabular}{|c|c|}\\toprule A & B \\\\ \\midrule 1 & 2 \\\\ \\bottomrule\\end{tabular}", "<table>\n<tr><td>A</td><td>B</td></tr>\n<tr><td>1</td><td>2</td></tr>\n</table>", []],
        ["\\begin{custom}inside\\end{custom}", "<div class=\"custom\">\ninside</div>", []],
        ["\\begin{foo\"bar}x\\end{foo\"bar}", "<div class=\"foo\"bar\">\nx</div>", []],
        ["\\href{https://example.com}{Link text}", "<a href=\"https://example.com\">Link text</a>", []],
        ["\\href{https://a.com?x=1&y=2}{A & B}", "<a href=\"https://a.com?x=1&amp;y=2\">A &amp; B</a>", []],
        ["Line one \\\\ line two", "Line one<br>\nline two", []],
        ["\\hrule", "<hr>", []],
        ["$E = mc^2$", "<span class=\"math-inline\"><code>E = mc^2</code></span>", []],
        ["$$\\sum_{i=1}^{n} i$$", "<div class=\"math-display\"><code>\\sum_{i=1}^{n} i</code></div>", []],
        ["$E = mc^2$ and $$\\sum_{i=1}^{n} i$$", "<span class=\"math-inline\"><code>E = mc^2</code></span> and<div class=\"math-display\"><code>\\sum_{i=1}^{n} i</code></div>", []],
        ["$unterminated", "<span class=\"math-inline\"><code>unterminated</code></span>", ["unterminated inline math: missing closing $"]],
        ["% This is a comment\nText", "<!-- % This is a comment -->\nText", []],
        ["\\documentclass[12pt]{article}\n\\usepackage{amsmath}\nBody", "Body", []],
        ["\\section{Valid} \\invalidcommand{test}", "<h1>Valid</h1>\n\\invalidcommand{test}", []],
        ["Special <chars> & \"quotes\" 'apos'", "Special &lt;chars&gt; &amp; &quot;quotes&quot; &#39;apos&#39;", []],
        ["a_b^c & d ] [ }", "a_b^c &amp; d ] [ }", []],
        ["\\section", "<h1></h1>", ["expected next token to be LBRACE, got EOF instead"]],
        ["\\section{unclosed", "<h1>unclosed</h1>", ["unterminated group: missing closing }"]],
        ["\\paragraph{P}\\subparagraph{S}\\subsubsection{SS}", "<h4>P</h4>\n<h5>S</h5>\n<h3>SS</h3>", []],
        ["\\underline{u}\\sout{s}\\textsuperscript{sp}\\textsubscript{sb}\\texttt{tt}", "<u>u</u><s>s</s><sup>sp</sup><sub>sb</sub><code>tt</code>", []],
        ["\\begin{itemize}\n\\item First item\n\\item Second item with \\texttt{code}\n\\end{itemize}", "<ul>\n<li>First item</li>\n<li>Second item with <code>code</code></li>\n</ul>", []],
        ["\n\t\t\\section{Introduction}\n\n\t\tThis document demonstrates the \\textbf{LaTeX to HTML} converter.\n\n\t\t\\subsection{Features}\n\n\t\tThe converter supports:\n\n\t\t\\begin{itemize}\n\t\t\\item Text formatting like \\textit{italic} and \\textbf{bold}\n\t\t\\item Mathematical expressions: $E = mc^2$\n\t\t\\item Code blocks: \\texttt{func main()}\n\t\t\\item Links: \\href{https://golang.org}{Go Language}\n\t\t\\end{itemize}\n\n\t\t\\subsection{Mathematics}\n\n\t\tDisplay math:\n\t\t$$\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}$$\n\n\t\tInline math: $\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$\n\t", "<h1>Introduction</h1>\nThis document demonstrates the <strong>LaTeX to HTML</strong> converter.<h2>Features</h2>\nThe converter supports:<ul>\n<li>Text formatting like <em>italic</em> and <strong>bold</strong></li>\n<li>Mathematical expressions: <span class=\"math-inline\"><code>E = mc^2</code></span></li>\n<li>Code blocks: <code>func main()</code></li>\n<li>Links: <a href=\"https://golang.org\">Go Language</a></li>\n</ul>\n<h2>Mathematics</h2>\nDisplay math:<div class=\"math-display\"><code>\\int_{-\\infty}^{\\infty} e^{-x^2} dx = \\sqrt{\\pi}</code></div>\nInline math: <span class=\"math-inline\"><code>\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}</code></span>", []],
        ["\\begin{itemize}\\item x", "<ul>\n<li>x</li>\n</ul>", ["unterminated environment: missing \\end{itemize}"]],
        ["\\end{itemize} stray", "\\end{itemize} stray", []],
        ["\\begin x", "x", ["expected next token to be LBRACE, got TEXT instead"]],
        ["\\begin{quote}\\section{In}\\textbf{b}\\end{quote}", "<blockquote>\n<h1>In</h1>\n<strong>b</strong></blockquote>", []],
        ["\\begin{tabular}{l}\\textbf{H} & $x$ \\\\\\end{tabular}", "<table>\n<tr><td><strong>H</strong></td><td><span class=\"math-inline\"><code>x</code></span></td></tr>\n</table>", []],
        ["{group} [opt]", "{group} [opt]", []],
        ["\\foo\\bar baz", "\\foo\\bar baz", []],
        ["\\textit{nested {braces} here}", "<em>nested {braces} here</em>", []],
        ["\\href{u}", "<a href=\"u\"></a>", ["expected next token to be LBRACE, got EOF instead"]],
        ["\\begin{itemize}\\item a\\end{enumerate}\\item b\\end{itemize}", "<ul>\n<li>a</li>\n<li>b</li>\n</ul>", ["\\end{enumerate} does not match \\begin{itemize}"]],
        ["\u0001ctrl\u007f", "\u0001ctrl\u007f", []],
        ["\r\nwin\r\nlines", "win lines", []],
        ["\\begin{itemize}\\item one\\end{itemize}\n\\section{After}", "<ul>\n<li>one</li>\n</ul>\n<h1>After</h1>", []],
    ];

    it.each(cases)('%j', (input, expectedBody, expectedErrors) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expectedBody);
        expect(parseLatex(input).errors).toEqual(expectedErrors);
    });

    // Intentional deviation: Go re-encodes each non-ASCII byte that starts a
    // token as a Latin-1 rune ("élan" -> "Ã©lan"); the port preserves it.
    it.each([
        ['café élan naïve', 'café élan naïve'],
        ['\\textbf{élan}', '<strong>élan</strong>'],
        ['x 😀 y', 'x 😀 y'],
    ])('non-ASCII %j keeps characters intact', (input, expectedBody) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expectedBody);
    });
});

// Regression tests for https://github.com/wwelden/Keystroke/issues/25.
describe('LaTeX to HTML content loss (#25)', () => {
    it('keeps spaces between words in body text', () => {
        expect(latexToHtmlBodyOnly('Hello world')).toBe('Hello world');
        expect(latexToHtmlBodyOnly('\\textbf{a} b c')).toBe('<strong>a</strong> b c');
        expect(latexToHtmlBodyOnly('one\ntwo')).toBe('one two');
    });

    // #132: '\0' is the lexer's end-of-input mark, so a NUL in the source
    // used to end the document there. It now reads as U+FFFD, as in Markdown.
    it('keeps the text after a NUL character, as U+FFFD', () => {
        expect(latexToHtmlBodyOnly('before\0after')).toBe('before\uFFFDafter');
        expect(latexToHtmlBodyOnly('\0a\0\0b\0')).toBe('\uFFFDa\uFFFD\uFFFDb\uFFFD');
    });

    it('keeps the text after a NUL inside an argument, math, a comment or verbatim', () => {
        expect(latexToHtmlBodyOnly('\\textbf{a\0b} after')).toBe('<strong>a\uFFFDb</strong> after');
        expect(latexToHtmlBodyOnly('$x\0y$ after')).toBe('<span class="math-inline"><code>x\uFFFDy</code></span> after');
        expect(latexToHtmlBodyOnly('% note\0more\nafter')).toBe('<!-- % note\uFFFDmore -->\nafter');
        expect(latexToHtmlBodyOnly('\\begin{verbatim}\na\0b\n\\end{verbatim}\nafter')).toBe(
            '<pre><code>a\uFFFDb</code></pre>\nafter',
        );
        expect(latexToHtmlBodyOnly('\\section{T\0i} after')).toBe('<h1>T\uFFFDi</h1>\nafter');
    });

    it('keeps whitespace just inside an argument\'s braces', () => {
        expect(latexToHtmlBodyOnly('\\textbf{one }two')).toBe('<strong>one</strong> two');
        expect(latexToHtmlBodyOnly('one\\textbf{ two}')).toBe('one <strong>two</strong>');
        expect(latexToHtmlBodyOnly('a\\textit{ b }c')).toBe('a <em>b</em> c');
        expect(latexToHtmlBodyOnly('\\href{u}{ link }x')).toBe('<a href="u">link</a> x');
        expect(latexToHtmlBodyOnly('\\section{ Title } x')).toBe('<h1>Title</h1>\nx');
    });

    it('escapes the lstlisting language in the class attribute', () => {
        expect(latexToHtmlBodyOnly('\\begin{lstlisting}[language="><script>x]\ny\n\\end{lstlisting}'))
            .toBe('<pre><code class="language-&quot;&gt;&lt;script&gt;x">y</code></pre>');
    });

    it('uses the lstlisting language when written with spaces around =', () => {
        expect(latexToHtmlBodyOnly('\\begin{lstlisting}[language = go]\nx\n\\end{lstlisting}'))
            .toBe('<pre><code class="language-go">x</code></pre>');
    });

    it('does not add spaces where the source had none', () => {
        expect(latexToHtmlBodyOnly('\\textbf{a}b')).toBe('<strong>a</strong>b');
        expect(latexToHtmlBodyOnly('  padded  ')).toBe('padded');
    });

    it('keeps the argument of a command with options', () => {
        const { document, errors } = parseLatex('\\textbf[opt]{bold} after');
        expect(errors).toEqual([]);
        expect(latexToHtmlBodyOnly('\\textbf[opt]{bold} after')).toBe('<strong>bold</strong> after');
        expect(document.children).toHaveLength(3);
    });

    it('keeps lstlisting content after options', () => {
        expect(latexToHtmlBodyOnly('\\begin{lstlisting}[language=go]\nfmt.Println(x)\n\\end{lstlisting}'))
            .toBe('<pre><code class="language-go">fmt.Println(x)</code></pre>');
    });

    it('renders lstlisting verbatim, escaped, with line breaks and indentation', () => {
        const input = '\\begin{lstlisting}[language=go]\nif x < 1 {\n    return $a & b$ % not a comment\n}\n\\end{lstlisting} after';
        expect(latexToHtmlBodyOnly(input)).toBe(
            '<pre><code class="language-go">if x &lt; 1 {\n    return $a &amp; b$ % not a comment\n}</code></pre>\nafter',
        );
    });

    it('renders verbatim literally, keeping % and markup as text (#69)', () => {
        const input = '\\begin{verbatim}[opt] abc%note\n  \\textbf{x} $a & b$ <i>\n\\end{verbatim} after';
        expect(latexToHtmlBodyOnly(input)).toBe(
            '<pre><code>[opt] abc%note\n  \\textbf{x} $a &amp; b$ &lt;i&gt;</code></pre>\nafter',
        );
    });

    it('renders every \\item inside its own <li>', () => {
        expect(latexToHtmlBodyOnly('\\begin{itemize}\n\\item One two\n\\item Three\n\\end{itemize}'))
            .toBe('<ul>\n<li>One two</li>\n<li>Three</li>\n</ul>');
        expect(latexToHtmlBodyOnly('\\begin{enumerate}\\item a\\item b\\item c\\end{enumerate}'))
            .toBe('<ol>\n<li>a</li>\n<li>b</li>\n<li>c</li>\n</ol>');
    });

    it('closes a list before content that follows it', () => {
        expect(latexToHtmlBodyOnly('\\begin{itemize}\\item one\\end{itemize}\n\\section{After}'))
            .toBe('<ul>\n<li>one</li>\n</ul>\n<h1>After</h1>');
    });

    it('does not emit an empty row after a final \\\\ and newline', () => {
        expect(latexToHtmlBodyOnly('\\begin{tabular}{c}\na \\\\\nb \\\\\n\\end{tabular}'))
            .toBe('<table>\n<tr><td>a</td></tr>\n<tr><td>b</td></tr>\n</table>');
    });

    it('keeps spaces inside optional arguments', () => {
        const { document } = parseLatex('\\begin{lstlisting}[language=Python, caption=Hello World]\nx\n\\end{lstlisting}');
        expect((document.children[0] as EnvironmentNode).options).toBe('language=Python, caption=Hello World');
    });

    it('keeps the \\end of a table whose last row has no \\\\', () => {
        expect(latexToHtmlBodyOnly('\\begin{tabular}{l}A & B\\end{tabular} x'))
            .toBe('<table>\n<tr><td>A</td><td>B</td></tr>\n</table>\nx');
    });
});

// Issue #35: formatting commands parse their brace content into child nodes,
// so nested commands render instead of appearing as literal text.
describe('nested formatting commands', () => {
    it.each([
        [String.raw`\textbf{bold \textit{inner}}`, '<strong>bold <em>inner</em></strong>'],
        [String.raw`\textit{\textbf{x}}`, '<em><strong>x</strong></em>'],
        [String.raw`\underline{a \sout{b \textsuperscript{c \textsubscript{d}}} e}`, '<u>a <s>b <sup>c <sub>d</sub></sup></s> e</u>'],
        [String.raw`\textbf{see \texttt{code}}`, '<strong>see <code>code</code></strong>'],
        [String.raw`\textbf{a {\textit{b}} c}`, '<strong>a {<em>b</em>} c</strong>'],
        [String.raw`\textbf{go \href{https://x.io/?a=1&b=2}{\textit{here}} now}`, '<strong>go <a href="https://x.io/?a=1&amp;b=2"><em>here</em></a> now</strong>'],
        [String.raw`\href{https://e.com}{A \textbf{B}}`, '<a href="https://e.com">A <strong>B</strong></a>'],
        // Optional argument before the mandatory brace
        [String.raw`\textbf{\textit[opt]{b}}`, '<strong><em>b</em></strong>'],
        [String.raw`\textbf{a \textit[o] {b} c}`, '<strong>a <em>b</em> c</strong>'],
        // Spaces just inside a nested command's braces separate it from its siblings
        [String.raw`\textbf{a\textit{ b }c}`, '<strong>a <em>b</em> c</strong>'],
        [String.raw`\textbf{a \textit{ b } c}`, '<strong>a <em>b</em> c</strong>'],
        [String.raw`\textbf{\textit{x}\textit{ y }\textit{z}}`, '<strong><em>x</em> <em>y</em> <em>z</em></strong>'],
        [String.raw`\textbf{\textit{ b }}`, '<strong><em>b</em></strong>'],
        [String.raw`\textbf{a\href{u}{ t }b}`, '<strong>a <a href="u">t</a> b</strong>'],
    ])('%s', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
        expect(parseLatex(input).errors).toEqual([]);
    });

    it.each([
        // Plain text and whitespace inside the braces
        [String.raw`\textbf{bold text}`, '<strong>bold text</strong>'],
        [String.raw`\textbf{  padded  words  }`, '<strong>padded words</strong>'],
        [String.raw`\textbf{}`, '<strong></strong>'],
        [String.raw`\textbf{<b> & "q"}`, '<strong>&lt;b&gt; &amp; &quot;q&quot;</strong>'],
        ['\\textbf{a\nb}', '<strong>a\nb</strong>'],
        // \texttt content stays literal
        [String.raw`\texttt{\textbf{x}}`, '<code>\\textbf{x}</code>'],
        [String.raw`\textbf{a \texttt{\textit{y}} b}`, '<strong>a <code>\\textit{y}</code> b</strong>'],
        // Unsupported commands, or supported ones without a brace argument, stay literal
        [String.raw`\textbf{a \foo{b} c}`, '<strong>a \\foo{b} c</strong>'],
        [String.raw`\textbf{a \textit b}`, '<strong>a \\textit b</strong>'],
        [String.raw`\textbf{\textit[o]}`, '<strong>\\textit[o]</strong>'],
        [String.raw`\textbf{\textit[o}`, '<strong>\\textit[o</strong>'],
        [String.raw`\textbf{\href[o]{u}{t}}`, '<strong>\\href[o]{u}{t}</strong>'],
        // Spaces outside the inner braces are unchanged
        [String.raw`\textbf{a\textit{b}c}`, '<strong>a<em>b</em>c</strong>'],
        [String.raw`\textbf{$x$}`, '<strong>$x$</strong>'],
    ])('%s keeps text, whitespace and literals', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
    });

    it('keeps the source text in CommandNode.value', () => {
        const doc = parseLatex(String.raw`\textbf{a \textit{b} \href{u}{c}}`).document;
        expect((doc.children[0] as CommandNode).value).toBe(String.raw`a \textit{b} \href{u}{c}`);
        const withOptions = parseLatex(String.raw`\textbf{\textit[o]{b}}`).document;
        expect((withOptions.children[0] as CommandNode).value).toBe(String.raw`\textit[o]{b}`);
    });

    it('stops at an unclosed group without consuming past EOF', () => {
        expect(latexToHtmlBodyOnly(String.raw`\textbf{a \textit{b`)).toBe('<strong>a <em>b</em></strong>');
    });
});


// Regression tests for https://github.com/wwelden/Keystroke/issues/122.
describe('LaTeX section titles (#122)', () => {
    const body = (input: string): [string, string[]] => [latexToHtmlBodyOnly(input), parseLatex(input).errors];

    it.each([
        [String.raw`\section[Short]{Long}`, '<h1>Long</h1>'],
        [String.raw`\subsection*[Short]{Long} after`, '<h2>Long</h2>\nafter'],
        [String.raw`\section [Short] {Long}`, '<h1>Long</h1>'],
        ['\\section[Short\ntitle]{Long}', '<h1>Long</h1>'],
        [String.raw`\section[A short $x$ one]{The \textit{long} one}`, '<h1>The <em>long</em> one</h1>'],
    ])('%s shows the long title and drops the short one', (input, expected) => {
        expect(body(input)).toEqual([expected, []]);
    });

    it.each([
        [String.raw`\section{The \textbf{bold} title}`, '<h1>The <strong>bold</strong> title</h1>'],
        [String.raw`\subsection{\textit{a \textbf{b}} \texttt{c}}`, '<h2><em>a <strong>b</strong></em> <code>c</code></h2>'],
        [String.raw`\section{\href{https://example.com}{link}}`, '<h1><a href="https://example.com">link</a></h1>'],
        [String.raw`\section{a\textbf{ b }c}`, '<h1>a <strong>b</strong> c</h1>'],
        [String.raw`\section{\$5 \textbf{off}}`, '<h1>$5 <strong>off</strong></h1>'],
        [
            String.raw`\section{\textbf{Law}: $\textbf{F}$ and $$\textit{x}$$ \textit{ok}}`,
            String.raw`<h1><strong>Law</strong>: $\textbf{F}$ and $$\textit{x}$$ <em>ok</em></h1>`,
        ],
        // ...also inside a command in the title
        [String.raw`\section{\textbf{Vector $\textbf{v}$}}`, String.raw`<h1><strong>Vector $\textbf{v}$</strong></h1>`],
        [String.raw`\section{\href{u}{$\textit{x}$ \textit{y}}}`, String.raw`<h1><a href="u">$\textit{x}$ <em>y</em></a></h1>`],
    ])('%s renders the commands in its title', (input, expected) => {
        expect(body(input)).toEqual([expected, []]);
    });

    it('escapes title text around and inside nested commands', () => {
        expect(latexToHtmlBodyOnly(String.raw`\section{a <b> \textit{<i>} & "c"}`))
            .toBe('<h1>a &lt;b&gt; <em>&lt;i&gt;</em> &amp; &quot;c&quot;</h1>');
        expect(latexToHtmlBodyOnly(String.raw`\section{\href{javascript:alert(1)}{x}}`)).toBe('<h1>x</h1>');
        expect(latexToHtmlBodyOnly(String.raw`\section{\href{"><script>}{x}}`))
            .toBe('<h1><a href="&quot;&gt;&lt;script&gt;">x</a></h1>');
    });

    it.each([
        [String.raw`\section*{A}`, '<h1>A</h1>', []],
        [String.raw`\section{Up 5\% <now>}`, '<h1>Up 5% &lt;now&gt;</h1>', []],
        [String.raw`\section{The $x$ case}`, '<h1>The $x$ case</h1>', []],
        [String.raw`\section{a \foo{b} \textbf c}`, '<h1>a \\foo{b} \\textbf c</h1>', []],
        // An optional argument that no {title} follows is still not a short title
        [String.raw`\section[Short] text`, '<h1></h1>\n[Short] text', ['expected next token to be LBRACE, got LBRACKET instead']],
        ['\\section[unclosed\n\nrest', '<h1></h1>\n<p>[unclosed</p>\n<p>rest</p>', ['expected next token to be LBRACE, got LBRACKET instead']],
        // An unclosed "[" does not reach a later "]{" in another paragraph
        [
            '\\section[Intro\n\nSome prose.\n\nAs in \\cite[p. 5]{knuth}, it works.',
            '<h1></h1>\n<p>[Intro</p>\n<p>Some prose.</p>\n<p>As in \\cite[p. 5]{knuth}, it works.</p>',
            ['expected next token to be LBRACE, got LBRACKET instead'],
        ],
        // ...and the scan that stopped at the blank line does not hide \textit[o p]{c} from \textbf
        [
            '\\section[a \\textbf{b \\textit[o\n\np]{c}}',
            '<h1></h1>\n[a <strong>b <em>c</em></strong>',
            ['expected next token to be LBRACE, got LBRACKET instead'],
        ],
        // Math stays whole for MathJax, even around formatting commands
        [String.raw`\section{Force $\textbf{F} = m\textbf{a}$}`, String.raw`<h1>Force $\textbf{F} = m\textbf{a}$</h1>`, []],
        [String.raw`\section{a $x \textbf{b}}`, String.raw`<h1>a $x \textbf{b}</h1>`, []],
    ])('%s renders as it did before', (input, expected, errors) => {
        expect(body(input)).toEqual([expected, errors]);
    });

    it('stops at an unclosed title without consuming past EOF', () => {
        expect(body(String.raw`\section{a \textbf{b`)).toEqual([
            '<h1>a <strong>b</strong></h1>',
            ['unterminated group: missing closing }', 'unterminated group: missing closing }'],
        ]);
    });

    it('scans ahead once over a run of unclosed short titles (#121)', () => {
        const input = String.raw`\section[`.repeat(2000);
        const spy = jest.spyOn(Lexer.prototype, 'nextToken');
        try {
            parseLatex(input);
            // 4001 tokens: one pass to parse plus one failed scan. A scan per "[" would take ~2000 passes.
            expect(spy.mock.calls.length).toBeLessThan(3 * 4001);
        } finally {
            spy.mockRestore();
        }
    });

    it('keeps the source text in SectionNode.title', () => {
        const title = (input: string): string => (parseLatex(input).document.children[0] as SectionNode).title;
        expect(title(String.raw`\section{The \textbf{bold} title}`)).toBe(String.raw`The \textbf{bold} title`);
        expect(title(String.raw`\section[Short]{Long}`)).toBe('Long');
        expect(title(String.raw`\section{ Up 5\% }`)).toBe('Up 5%');
        expect(title(String.raw`\section{5\% of \textbf{ 50\% }}`)).toBe(String.raw`5\% of \textbf{50\%}`);
    });

    it('renders a plain title from SectionNode.title, so an edited title still shows', () => {
        const converter = new Converter();
        const doc = converter.convertToAST(String.raw`\section{Intro}`);
        const section = doc.children[0] as SectionNode;
        expect(section.children).toEqual([]);
        section.title = '1. <Intro>';
        expect(converter.renderAST(doc)).toContain('<h1>1. &lt;Intro&gt;</h1>');
    });

    it('renders an edited title instead of the children parsed from the old one', () => {
        const converter = new Converter();
        const doc = converter.convertToAST(String.raw`\section{The \textbf{bold} one}`);
        const section = doc.children[0] as SectionNode;
        expect(converter.renderAST(doc)).toContain('<h1>The <strong>bold</strong> one</h1>');
        section.title = '1. <New>';
        expect(converter.renderAST(doc)).toContain('<h1>1. &lt;New&gt;</h1>');
    });

    it('passes the render context to title children', () => {
        const section = new SectionNode(1, 'x');
        section.children = [new MathNode('x', false)];
        expect(section.renderHTML({ mathDelimiters: true })).toBe('<h1><span class="math-inline">\\(x\\)</span></h1>\n');
    });
});

describe('LaTeX link destination schemes', () => {
    it.each(['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,test', 'vbscript:msgbox(1)', 'java\tscript:alert(1)'])('renders an unsafe link as plain content: %s', url => {
        expect(latexToHtmlBodyOnly('\\textbf{\\href{' + url + '}{click}}')).toBe('<strong>click</strong>');
        expect(latexToHtmlBodyOnly('\\href{' + url + '}{click}')).toBe('click');
    });

    it.each(['https://example.com', 'http://example.com', 'mailto:a@example.com', 'tel:123', '/docs', '#section'])('keeps supported link destinations: %s', url => {
        expect(latexToHtmlBodyOnly('\\textbf{\\href{' + url + '}{click}}')).toBe('<strong><a href="' + url + '">click</a></strong>');
    });
});

describe('LaTeX escaped special characters', () => {
    it.each([
        [String.raw`50\%done`, '50%done'],
        [String.raw`100\% \& more`, '100% &amp; more'],
        [String.raw`\$5 \#1 a\_b \{x\}`, '$5 #1 a_b {x}'],
        [String.raw`\textbf{50\%done} after`, '<strong>50%done</strong> after'],
        [String.raw`\section{Up 5\%}`, '<h1>Up 5%</h1>'],
        [String.raw`$50\%$`, String.raw`<span class="math-inline"><code>50\%</code></span>`],
        ['a % comment', 'a<!-- % comment -->'],
    ])('%s renders as literal text', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
    });
});

describe('LaTeX blank-line paragraphs (#67)', () => {
    it.each([
        ['First.\n\nSecond.', '<p>First.</p>\n<p>Second.</p>'],
        ['First.\n  \n\n\nSecond.', '<p>First.</p>\n<p>Second.</p>'],
        ['First.\r\n\r\nSecond.', '<p>First.</p>\n<p>Second.</p>'],
        ['One\ntwo\n\nthree', '<p>One two</p>\n<p>three</p>'],
        ['A\\\\ B\n\nC', '<p>A<br>\nB</p>\n<p>C</p>'],
        ['\\textbf{A}\n\n$x$ y', '<p><strong>A</strong></p>\n<p><span class="math-inline"><code>x</code></span> y</p>'],
        ['\\section{X}\n\nText\n\nMore', '<h1>X</h1>\n<p>Text</p>\n<p>More</p>'],
        ['\\begin{quote}\nA\n\nB\n\\end{quote}', '<blockquote>\n<p>A</p>\n<p>B</p>\n</blockquote>'],
        ['\\begin{itemize}\n\\item A\n\nB\n\\end{itemize}', '<ul>\n<li><p>A</p>\n<p>B</p>\n</li>\n</ul>'],
    ])('%j renders separate paragraphs', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
    });

    it.each([
        ['First.\nSecond.', 'First. Second.'],
        ['A\n%c\nB', 'A<!-- %c -->\nB'],
        ['\\section{X}\n\nText', '<h1>X</h1>\nText'],
        ['A\n\n\\section{X}\nB', 'A<h1>X</h1>\nB'],
        ['\\begin{itemize}\n\\item A\n\n\\item B\n\\end{itemize}', '<ul>\n<li>A</li>\n<li>B</li>\n</ul>'],
    ])('%j has no paragraph break', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
    });
});

// Issue #71: booktabs rules draw lines between rows; they are not cell text,
// and a rule on its own after the last \\ is not a row.
describe('tabular booktabs rules (#71)', () => {
    it.each([
        [String.raw`\begin{tabular}{l}\toprule A & B \\ \midrule 1 & 2 \\ \bottomrule\end{tabular}`],
        ['\\begin{tabular}{l}\n\\toprule\nA & B \\\\\n\\midrule\n1 & 2 \\\\\n\\bottomrule\n\\end{tabular}'],
        [String.raw`\begin{tabular}{l}\toprule[1pt] A & B \\ \midrule[0.5pt] 1 & 2 \\ \bottomrule[1pt]\end{tabular}`],
    ])('keeps rules out of the cells of %s', (input) => {
        const html = latexToHtmlBodyOnly(input);
        expect(html).not.toMatch(/rule|\[/);
        expect(html.match(/<tr>/g)).toHaveLength(2);
        expect(html).toContain('<tr><td>1</td><td>2</td></tr>');
    });
});

// Issue #65: tabular's required column specification is layout, not content,
// so it must not appear in the first cell.
describe('tabular column specification (#65)', () => {
    it.each([
        [String.raw`\begin{tabular}{ll}A&B\\\end{tabular}`],
        [String.raw`\begin{tabular}[t]{|c|c|}A & B \\\end{tabular}`],
        [String.raw`\begin{tabular}{p{2cm}l}A & B \\\end{tabular}`],
    ])('drops the spec from %s', (input) => {
        expect(latexToHtmlBodyOnly(input)).toBe('<table>\n<tr><td>A</td><td>B</td></tr>\n</table>');
    });
});

// Issue #123: \emph, the \hline and \cline table lines, and the commands the
// HTML -> LaTeX converter writes for \ ^ ~ were printed as LaTeX source.
describe('LaTeX \\emph, table lines and text symbols (#123)', () => {
    it.each([
        [String.raw`\emph{x} a\textbackslash b`, String.raw`<em>x</em> a\b`],
        [String.raw`\textbf{\emph{x} y}`, '<strong><em>x</em> y</strong>'],
        [String.raw`\section{An \emph{x}}`, '<h1>An <em>x</em></h1>'],
    ])('%s renders \\emph as emphasis', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
    });

    // A control word takes the spaces after it; an empty group ends it and
    // keeps them.
    it.each([
        [String.raw`x\textasciicircum 2 \textasciitilde y`, 'x^2 ~y'],
        [String.raw`a\textbackslash{} b \textasciitilde{}c`, String.raw`a\ b ~c`],
        [String.raw`a\textbackslash {}b`, String.raw`a\b`],
        [String.raw`a\textbackslash   b`, String.raw`a\b`],
        [String.raw`a\textbackslash`, 'a\\'],
        [String.raw`\textbf{a\textbackslash b} c`, String.raw`<strong>a\b</strong> c`],
        [String.raw`\texttt{a\textasciitilde b}`, '<code>a~b</code>'],
        [String.raw`\section{a\textasciicircum b}`, '<h1>a^b</h1>'],
        [String.raw`\href{http://e.com/\textasciitilde u}{x}`, '<a href="http://e.com/~u">x</a>'],
        // The text around a symbol is still escaped
        [String.raw`<b>a\textbackslash b</b>`, String.raw`&lt;b&gt;a\b&lt;/b&gt;`],
        [String.raw`\begin{tabular}{ll}a\textbackslash & b \\\end{tabular}`, '<table>\n<tr><td>a\\</td><td>b</td></tr>\n</table>'],
    ])('%s renders the symbol as its character', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
    });

    it.each([
        [String.raw`$a\textbackslash b$`, String.raw`<span class="math-inline"><code>a\textbackslash b</code></span>`],
        [String.raw`\section{$a\textasciicircum b$ \textbf{x\textasciicircum}}`, String.raw`<h1>$a\textasciicircum b$ <strong>x^</strong></h1>`],
        [String.raw`\section{$a\textbackslash{}b$ c\textbackslash{}d}`, String.raw`<h1>$a\textbackslash{}b$ c\d</h1>`],
        [String.raw`\section{\textbf{$a\textasciitilde b$}}`, String.raw`<h1><strong>$a\textasciitilde b$</strong></h1>`],
    ])('%s keeps a symbol command as source inside math', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
    });

    it('returns the original characters from an HTML -> LaTeX -> HTML round trip', () => {
        const latex = htmlToLatexBodyOnly('<p>a\\b x^2 ~y</p>');
        expect(latex).toContain(String.raw`\textbackslash`);
        expect(latexToHtmlBodyOnly(latex)).toBe('a\\b x^2 ~y');
    });

    it.each([
        ['\\begin{tabular}{|l|l|}\n\\hline\na & b \\\\\n\\hline\n\\end{tabular}', '<table>\n<tr><td>a</td><td>b</td></tr>\n</table>'],
        [String.raw`\begin{tabular}{ll}\hline\hline a & b \\ \cline{1-2} c & d \\ \hline\end{tabular}`, '<table>\n<tr><td>a</td><td>b</td></tr>\n<tr><td>c</td><td>d</td></tr>\n</table>'],
        [String.raw`\begin{tabular}{ll}a & b \\ \cline{2-2}\end{tabular}`, '<table>\n<tr><td>a</td><td>b</td></tr>\n</table>'],
        // Only the booktabs rules take an optional [width]
        [String.raw`\begin{tabular}{ll}\hline [x] & b \\\end{tabular}`, '<table>\n<tr><td>[x]</td><td>b</td></tr>\n</table>'],
    ])('keeps \\hline and \\cline out of the cells of %j', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
    });

    it.each([
        [String.raw`\foo{x} \emphasis{y} a\textbackslashes b`, String.raw`\foo{x} \emphasis{y} a\textbackslashes b`],
        [String.raw`\textasciicircumflex \hlinefill`, String.raw`\textasciicircumflex \hlinefill`],
        [String.raw`\begin{tabular}{ll}\hlines a & \clines{1-2} b \\\end{tabular}`, '<table>\n<tr><td>\\hlines a</td><td>\\clines{1-2} b</td></tr>\n</table>'],
        // Table lines mean nothing outside a table, where they stay as written
        [String.raw`a \hline b \cline{1-2}`, String.raw`a \hline b \cline{1-2}`],
    ])('renders %s as before', (input, expected) => {
        expect(latexToHtmlBodyOnly(input)).toBe(expected);
    });
});

// #129: htmlToLatex numbers an <ol start> or <li value> with \setcounter, which
// came back as literal text inside the <ol>.
describe('enumerate counters (#129)', () => {
    const R = String.raw;

    it('reads \\setcounter before the first \\item as the start of the list', () => {
        expect(latexToHtmlBodyOnly(R`\begin{enumerate}
\setcounter{enumi}{4}
\item a
\item b
\end{enumerate}`)).toBe('<ol start="5">\n<li>a</li>\n<li>b</li>\n</ol>');
    });

    it('reads \\setcounter before a later \\item as the value of that item', () => {
        expect(latexToHtmlBodyOnly(R`\begin{enumerate}
\item a
\setcounter{enumi}{7}
\item b
\setcounter{enumi}{-3}
\item c
\end{enumerate}`)).toBe('<ol>\n<li>a</li>\n<li value="8">b</li>\n<li value="-2">c</li>\n</ol>');
    });

    it('numbers the list at the level the counter belongs to', () => {
        expect(latexToHtmlBodyOnly(R`\begin{enumerate}
\item a\begin{enumerate}
\setcounter{enumii}{2}
\item b
\setcounter{enumi}{8}
\item c
\end{enumerate}

\item d
\end{enumerate}`)).toBe(
            '<ol>\n<li>a<ol start="3">\n<li>b</li>\n<li>c</li>\n</ol>\n</li>\n<li value="9">d</li>\n</ol>',
        );
        // An itemize is not an enumerate level, and its items take no number
        expect(latexToHtmlBodyOnly(R`\begin{enumerate}\item a\begin{itemize}\setcounter{enumi}{6}\item b\end{itemize}\item c\end{enumerate}`))
            .toBe('<ol>\n<li>a<ul>\n<li>b</li>\n</ul>\n</li>\n<li value="7">c</li>\n</ol>');
    });

    it('drops a counter of a level that is not open, as LaTeX resets it when the list begins', () => {
        expect(latexToHtmlBodyOnly(R`\setcounter{enumi}{4}\begin{enumerate}\setcounter{enumii}{4}\item a\end{enumerate}`))
            .toBe('<ol>\n<li>a</li>\n</ol>');
        expect(latexToHtmlBodyOnly(R`\begin{enumerate}\item a\setcounter{enumi}{4}\end{enumerate}\begin{enumerate}\item b\end{enumerate}`))
            .toBe('<ol>\n<li>a</li>\n</ol>\n<ol>\n<li>b</li>\n</ol>');
    });

    it('uses the last counter set before an item', () => {
        expect(latexToHtmlBodyOnly(R`\begin{enumerate}\setcounter{enumi}{4}\setcounter{enumi}{9}\item a\end{enumerate}`))
            .toBe('<ol start="10">\n<li>a</li>\n</ol>');
    });

    it('leaves any other \\setcounter as it was', () => {
        for (const other of [
            R`\setcounter{page}{4}`, R`\setcounter{enumv}{4}`, R`\setcounter{enumi}{x}`, R`\setcounter{enumi}{1.5}`,
            R`\setcounter{enumi}{99999999999}`, R`\setcounter{enumi}{\value{page}}`, R`\setcounter{enumi}`, R`\setcounter`,
        ]) {
            const html = latexToHtmlBodyOnly(R`\begin{enumerate}\item a ` + other + R` b\end{enumerate}`);
            expect(html).toContain(R`\setcounter`);
            expect(html).not.toContain('value=');
            expect(html).not.toContain('start=');
        }
    });

    it('converts the lists htmlToLatex numbers back to the same HTML', () => {
        for (const html of [
            '<ol start="5">\n<li>a</li>\n<li value="8">b</li>\n</ol>',
            '<ol>\n<li>a<ol start="3">\n<li>b</li>\n</ol>\n</li>\n<li value="7">c</li>\n</ol>',
            '<ol start="0">\n<li>a</li>\n<li value="-2">b</li>\n</ol>',
        ]) {
            expect(latexToHtmlBodyOnly(htmlToLatexBodyOnly(html))).toBe(html);
        }
        // A reversed list comes back with the number of each item spelled out
        expect(latexToHtmlBodyOnly(htmlToLatexBodyOnly('<ol reversed><li>a</li><li>b</li></ol>')))
            .toBe('<ol start="2">\n<li>a</li>\n<li value="1">b</li>\n</ol>');
    });
});
