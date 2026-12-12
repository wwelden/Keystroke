import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { convert } from '../src/convert/index';

const route = { from: 'markdown', to: 'latex' } as const;
const body = (input: string) => convert(input, { ...route, bodyOnly: true });

test('the standalone article wraps the same body and declares its packages', () => {
    const input = readFileSync(join(__dirname, 'fixtures/markdown-to-latex.md'), 'utf8');
    const output = body(input);
    expect(convert(input, route)).toBe(String.raw`\documentclass{article}
\usepackage{amsmath}
\usepackage{hyperref}
\begin{document}
${output}
\end{document}
`);
    expect(output).toContain(String.raw`\section{Costs \& rates}`);
    expect(output).toContain(String.raw`A \textbf{bold \emph{nested} phrase} costs 50\% of \#1.`);
    expect(output).toContain(String.raw`\href{https://example.org/a\_b?q=one\&n=2\%20x\#part}{A \& B}`);
    expect(output).toContain(String.raw`\texttt{a\_b = \{x\} \& 50\%} and \(x^{12} + y_n\)`);
    expect(output).toContain(String.raw`\begin{enumerate}
\setcounter{enumi}{2}
\item{} Third`);
    expect(output).toContain(String.raw`\begin{itemize}
\item{} Nested item
\end{itemize}`);
    expect(output).toContain(String.raw`\begin{verbatim}
const text = "100% & {ok}";
\end{verbatim}`);
    expect(output).toContain(String.raw`\[
\frac{a_1}{b^2}
\]`);
    expect(output).toContain('\\item{} [x] finished');
});

test('prose escapes TeX characters once and keeps paragraph and line boundaries', () => {
    expect(body('a & b % # _ ~ ^ | \\ { }')).toBe(
        String.raw`a \& b \% \# \_ \textasciitilde{} \textasciicircum{} \textbar{} \textbackslash{} \{ \}`);
    expect(body('a < b > c $5')).toBe(String.raw`a \textless{} b \textgreater{} c \$5`);
    expect(body('a\nb  \nc\n\nd')).toBe('a\nb\\\\\nc\n\nd');
    expect(body('')).toBe('');
});

test('math retains TeX syntax, grouping and scripts', () => {
    expect(body('$\\frac{a_1}{b^2}$')).toBe(String.raw`\(\frac{a_1}{b^2}\)`);
    expect(body('$x^(a+b) + y~ij$')).toBe(String.raw`\(x^{(a+b)} + y_{ij}\)`);
    expect(body('H~2~O')).toBe('H\\textsubscript{2}O');
});

test('literal environment terminators use escaped typewriter text', () => {
    expect(body('```\n\\end{verbatim}\n```')).toBe(String.raw`\noindent\texttt{\textbackslash{}end\{verbatim\}}\par`);
});

test('link and extension fallbacks keep readable text', () => {
    expect(body('[A & B](javascript:bad)')).toBe('A \\& B');
    expect(body('[a](https://host/a{b}#c)')).toBe(String.raw`\href{https://host/a\%7bb\%7d\#c}{a}`);
    expect(body('![alt & text](img.png) ~~old~~')).toBe('alt \\& text old');
    expect(body('| A | B |\n| --- | --- |\n| C | D |')).toBe('A \\textbar{} B\\par\nC \\textbar{} D\\par');
    expect(convert('---\nmeta\n---\nBody', { ...route, bodyOnly: true, options: { frontMatter: true } })).toBe('Body');
});
