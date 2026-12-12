import { convert } from '../src/convert/index';

const markdown = (input: string) => convert(input, { from: 'latex', to: 'markdown' });

test('imports only the document body, including formatted section titles and paragraphs', () => {
    const input = String.raw`\documentclass{article}
\usepackage{amsmath}
\title{Ignored}
\begin{document}
\section*{A \emph{test} \& $x_1$}
A \textbf{bold \emph{nested} \(x_2\)}.

Second paragraph.
\subsection[Short]{Long}
\end{document}ignored`;
    expect(markdown(input)).toBe('# A *test* & $x_1$\n\nA **bold *nested* $x_2$**.\n\nSecond paragraph.\n\n## Long');
});

test('decodes escaped text and keeps literal Markdown punctuation escaped', () => {
    expect(markdown(String.raw`\# \$ \% \& \_ \{ \} \textless{} \textbar{} \textgreater{}`))
        .toBe(String.raw`\# \$ % & \_ { } \< \| \>`);
});

test('restores link destinations, flattens labels and drops unsupported schemes', () => {
    expect(markdown(String.raw`\href{https://example.org/a\_b?a=1\&b=2}{A \textit{link}} \href{data:text/plain,hello}{label}`))
        .toBe('[A link](https://example.org/a_b?a=1&b=2) label');
});

test('preserves unknown command text and paragraph boundaries inside unsupported environments', () => {
    expect(markdown(String.raw`\unknown{abc}
\begin{custom}One

Two \textbf{words}\end{custom}
After`)).toBe('\\\\unknown{abc}\n\nOne\n\nTwo **words**\n\nAfter');
});

test.each(['equation', 'equation*'])('imports %s as unnumbered display math', env => {
    expect(markdown(`\\begin{${env}}\\frac{a_1}{b^2}\\end{${env}} Next.`)).toBe('$$\n\\frac{a_1}{b^2}\n$$\n\nNext.');
});

test('handles both dollar and paired math delimiters without parsing verbatim content', () => {
    expect(markdown(String.raw`$a$ and \(b\)
$$c$$
\[d\]
\begin{verbatim}
\(x\)  $y$ % z
\end{verbatim}`)).toBe('$a$ and $b$\n\n$$\nc\n$$\n\n$$\nd\n$$\n\n```\n\\(x\\)  $y$ % z\n```');
});

test.each([true, false])('round-trips Markdown through LaTeX with bodyOnly=%s', bodyOnly => {
    const source = [
        '# Rates & costs', 'A **bold *nested* phrase** and $x^2$. Read [notes](/a_b) or use `a_b`.',
        '3. Third\n4. Fourth\n   - Nested', '```\n100% & {ok}\n```', '$$\n\\frac{a}{b}\n$$', '> A quote.',
    ].join('\n\n');
    expect(markdown(convert(source, { from: 'markdown', to: 'latex', bodyOnly }))).toBe(source);
});

test('comments consume line endings without erasing preceding spaces or leaking into marks', () => {
    expect(markdown('one % hidden\n  two \\textbf{thr% hidden\n  ee}')).toBe('one two **three**');
});
