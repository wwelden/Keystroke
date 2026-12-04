import { Lexer } from '../../src/latex/Lexer';
import { Parser } from '../../src/latex/Parser';
import { TokenType } from '../../src/latex/Token';
import {
    Node,
    SectionNode,
    TextNode,
    CommandNode,
    EnvironmentNode,
    ItemNode,
    TableRowNode,
    MathNode,
    CommentNode,
} from '../../src/latex/Ast';
import { latexToHtmlBodyOnly } from '../../src/latex';

function newParser(input: string): Parser {
    return new Parser(new Lexer(input));
}

function findEnvironment(children: Node[], name?: string): EnvironmentNode | undefined {
    return children.find(
        (c): c is EnvironmentNode => c instanceof EnvironmentNode && (name === undefined || c.environment === name),
    );
}

describe('latex Parser', () => {
    it('constructor sets lexer and no errors', () => {
        const p = newParser('\\section{Test}');
        expect(p['lexer']).toBeDefined();
        expect(p['errors']).toHaveLength(0);
    });

    it('parses an empty document', () => {
        const doc = newParser('').parseDocument();
        expect(doc).toBeDefined();
        expect(doc.children).toHaveLength(0);
    });

    it('parses a simple section', () => {
        const doc = newParser('\\section{Introduction}').parseDocument();
        expect(doc.children).toHaveLength(1);
        const section = doc.children[0];
        expect(section).toBeInstanceOf(SectionNode);
        expect((section as SectionNode).level).toBe(1);
        expect((section as SectionNode).title).toBe('Introduction');
    });

    it('parses multiple sections', () => {
        const doc = newParser('\\section{First}\\subsection{Second}').parseDocument();
        expect(doc.children.length).toBeGreaterThanOrEqual(2);
        const sections = doc.children.filter((c): c is SectionNode => c instanceof SectionNode);
        expect(sections.some((s) => s.level === 1)).toBe(true);
        expect(sections.some((s) => s.level === 2)).toBe(true);
    });

    it.each([
        ['\\section{Title}', 1],
        ['\\subsection{Title}', 2],
        ['\\subsubsection{Title}', 3],
        ['\\paragraph{Title}', 4],
        ['\\subparagraph{Title}', 5],
    ])('parseSection %s -> level %i', (input, level) => {
        const doc = newParser(input).parseDocument();
        expect(doc.children).toHaveLength(1);
        expect(doc.children[0]).toBeInstanceOf(SectionNode);
        expect((doc.children[0] as SectionNode).level).toBe(level);
    });

    it.each([
        ['\\section*{Introduction}', 1],
        ['\\subsection*{Introduction}', 2],
        ['\\subsubsection*{Introduction}', 3],
        ['\\paragraph*{Introduction}', 4],
        ['\\subparagraph*{Introduction}', 5],
        ['\\section* {Introduction}', 1],
    ])('starred section %s keeps its title at level %i', (input, level) => {
        const p = newParser(input);
        const doc = p.parseDocument();
        expect(p.getErrors()).toEqual([]);
        expect(doc.children).toHaveLength(1);
        expect(doc.children[0]).toBeInstanceOf(SectionNode);
        expect((doc.children[0] as SectionNode).level).toBe(level);
        expect((doc.children[0] as SectionNode).title).toBe('Introduction');
    });

    it.each([
        ['\\textbf{bold}', TokenType.TEXTBF],
        ['\\textit{italic}', TokenType.TEXTIT],
        ['\\underline{underlined}', TokenType.UNDERLINE],
        ['\\sout{strikethrough}', TokenType.SOUT],
        ['\\textsuperscript{super}', TokenType.TEXTSUPERSCRIPT],
        ['\\textsubscript{sub}', TokenType.TEXTSUBSCRIPT],
        ['\\texttt{code}', TokenType.TEXTTT],
    ])('parseCommand %s', (input, type) => {
        const doc = newParser(input).parseDocument();
        expect(doc.children).toHaveLength(1);
        expect(doc.children[0]).toBeInstanceOf(CommandNode);
        expect((doc.children[0] as CommandNode).type).toBe(type);
    });

    it('parses itemize environment', () => {
        const doc = newParser('\\begin{itemize}\\item First\\item Second\\end{itemize}').parseDocument();
        expect(doc.children.length).toBeGreaterThan(0);
        const env = findEnvironment(doc.children);
        expect(env).toBeDefined();
        expect(env!.environment).toBe('itemize');
        expect(env!.type).toBe(TokenType.ITEMIZE);
    });

    it('parses enumerate environment', () => {
        const doc = newParser('\\begin{enumerate}\\item First\\item Second\\end{enumerate}').parseDocument();
        const env = findEnvironment(doc.children);
        expect(env).toBeDefined();
        expect(env!.environment).toBe('enumerate');
        expect(env!.type).toBe(TokenType.ENUMERATE);
    });

    it('parses items inside an environment', () => {
        const doc = newParser('\\begin{itemize}\\item Test item\\end{itemize}').parseDocument();
        const env = findEnvironment(doc.children);
        expect(env).toBeDefined();
        expect(env!.children.some((c) => c instanceof ItemNode)).toBe(true);
    });

    it('parses href', () => {
        const doc = newParser('\\href{https://example.com}{Link text}').parseDocument();
        expect(doc.children).toHaveLength(1);
        const cmd = doc.children[0] as CommandNode;
        expect(cmd).toBeInstanceOf(CommandNode);
        expect(cmd.type).toBe(TokenType.HREF);
        expect(cmd.value).toBe('Link text');
        expect(cmd.options).toBe('https://example.com');
    });

    it('parses line break', () => {
        const doc = newParser('\\\\').parseDocument();
        expect(doc.children).toHaveLength(1);
        expect(doc.children[0]).toBeInstanceOf(CommandNode);
        expect((doc.children[0] as CommandNode).type).toBe(TokenType.LINEBREAK);
    });

    it('parses hrule', () => {
        const doc = newParser('\\hrule').parseDocument();
        expect(doc.children).toHaveLength(1);
        expect(doc.children[0]).toBeInstanceOf(CommandNode);
        expect((doc.children[0] as CommandNode).type).toBe(TokenType.HRULE);
    });

    it.each([
        ['$E = mc^2$', false],
        ['$$\\sum_{i=1}^{n} i$$', true],
    ])('parseMath %s', (input, isDisplay) => {
        const doc = newParser(input).parseDocument();
        expect(doc.children).toHaveLength(1);
        expect(doc.children[0]).toBeInstanceOf(MathNode);
        expect((doc.children[0] as MathNode).isDisplay).toBe(isDisplay);
    });

    it('parses text', () => {
        const doc = newParser('Hello World').parseDocument();
        expect(doc.children.some((c) => c instanceof TextNode)).toBe(true);
    });

    it('parses comment', () => {
        const doc = newParser('% This is a comment').parseDocument();
        expect(doc.children).toHaveLength(1);
        expect(doc.children[0]).toBeInstanceOf(CommentNode);
        expect((doc.children[0] as CommentNode).type).toBe(TokenType.COMMENT);
    });

    it('getEnvironmentType maps environment names', () => {
        const p = newParser('');
        const cases: Array<[string, TokenType]> = [
            ['itemize', TokenType.ITEMIZE],
            ['enumerate', TokenType.ENUMERATE],
            ['tabular', TokenType.TABULAR],
            ['quote', TokenType.QUOTE],
            ['lstlisting', TokenType.LSTLISTING],
            ['unknown', TokenType.BEGIN],
        ];
        for (const [name, expected] of cases) {
            expect([name, p['getEnvironmentType'](name)]).toEqual([name, expected]);
        }
    });

    it('curTokenIs', () => {
        const p = newParser('\\section');
        expect(p['curTokenIs'](TokenType.SECTION)).toBe(true);
        expect(p['curTokenIs'](TokenType.TEXTBF)).toBe(false);
    });

    it('peekTokenIs', () => {
        const p = newParser('\\section{');
        expect(p['peekTokenIs'](TokenType.LBRACE)).toBe(true);
        expect(p['peekTokenIs'](TokenType.RBRACE)).toBe(false);
    });

    it('getErrors collects peek errors', () => {
        const p = newParser('');
        expect(p.getErrors()).toHaveLength(0);
        p['peekError'](TokenType.LBRACE);
        const errors = p.getErrors();
        expect(errors).toHaveLength(1);
        expect(errors[0]).toContain('expected next token to be');
        expect(errors[0]).toBe('expected next token to be LBRACE, got EOF instead');
    });

    it('parses a complex document without errors', () => {
        const input = `
		\\section{Introduction}

		This is a test document with \\textbf{bold} and \\textit{italic} text.

		\\subsection{Lists}

		\\begin{itemize}
		\\item First item
		\\item Second item with \\texttt{code}
		\\end{itemize}

		\\subsection{Math}

		Inline math: $E = mc^2$

		Display math:
		$$\\sum_{i=1}^{n} i = \\frac{n(n+1)}{2}$$

		\\subsection{Links}

		Visit \\href{https://golang.org}{Go website}.
	`;
        const p = newParser(input);
        const doc = p.parseDocument();
        expect(p.getErrors()).toEqual([]);
        expect(doc.children.length).toBeGreaterThan(0);
        expect(doc.children.filter((c) => c instanceof SectionNode).length).toBeGreaterThan(0);
    });

    it('parses tabular content into rows', () => {
        const doc = newParser('\\begin{tabular}{ll}Cell1 & Cell2 \\\\ Cell3 & Cell4 \\\\\\end{tabular}').parseDocument();
        const table = findEnvironment(doc.children, 'tabular');
        expect(table).toBeDefined();
        expect(table!.children.some((c) => c instanceof TableRowNode)).toBe(true);
    });

    it('skips \\documentclass', () => {
        const doc = newParser('\\documentclass[12pt]{article}').parseDocument();
        expect(doc.children).toHaveLength(0);
    });

    it('expectPeek advances on match and records an error otherwise', () => {
        const p = newParser('\\section{');
        expect(p['expectPeek'](TokenType.LBRACE)).toBe(true);
        expect(p['expectPeek'](TokenType.RBRACE)).toBe(false);
        expect(p.getErrors().length).toBeGreaterThan(0);
    });

    describe('unterminated constructs (#66)', () => {
        function errorsFor(input: string): string[] {
            const p = newParser(input);
            p.parseDocument();
            return p.getErrors();
        }

        it('reports unterminated inline and display math', () => {
            expect(errorsFor('$unfinished')).toEqual(['unterminated inline math: missing closing $']);
            expect(errorsFor('$$x')).toEqual(['unterminated display math: missing closing $$']);
        });

        it('reports an unterminated brace group', () => {
            expect(errorsFor('\\textbf{unfinished')).toEqual(['unterminated group: missing closing }']);
            expect(errorsFor('\\section{Title')).toEqual(['unterminated group: missing closing }']);
        });

        it('reports an unterminated optional argument', () => {
            expect(errorsFor('\\textbf[a')).toContain('unterminated optional argument: missing closing ]');
        });

        it('reports a mismatched \\end and the environment it leaves open', () => {
            expect(errorsFor('\\begin{quote}X\\end{itemize}')).toEqual([
                '\\end{itemize} does not match \\begin{quote}',
                'unterminated environment: missing \\end{quote}',
            ]);
        });

        it('reports an environment missing its \\end', () => {
            expect(errorsFor('\\begin{quote}X')).toEqual(['unterminated environment: missing \\end{quote}']);
            expect(errorsFor('\\begin{quote}X\\end{quote')).toEqual([
                'unterminated group: missing closing }',
                'unterminated environment: missing \\end{quote}',
            ]);
            expect(errorsFor('\\begin{lstlisting}\ncode')).toEqual(['unterminated environment: missing \\end{lstlisting}']);
        });

        it('reports nothing for terminated constructs', () => {
            const input = 'a $x$ $$y$$ \\textbf[o]{b} \\begin{itemize}\\item i\\end{itemize}\n' +
                '\\begin{lstlisting}\ncode\n\\end{lstlisting}\n\\begin{tabular}{cc}a & b \\\\\n\\end{tabular}';
            expect(errorsFor(input)).toEqual([]);
        });
    });

    // Inside a brace group every "\textit[" looks ahead for a matching "]{".
    // Each scan used to start over, so n unclosed brackets cost n scans.
    describe('optional-argument lookahead (#121)', () => {
        const R = String.raw;

        function countLexerCalls(run: () => void): number {
            const spy = jest.spyOn(Lexer.prototype, 'nextToken');
            try {
                run();
                return spy.mock.calls.length;
            } finally {
                spy.mockRestore();
            }
        }

        function tokenCount(input: string): number {
            const lexer = new Lexer(input);
            let count = 1;
            while (lexer.nextToken().type !== TokenType.EOF) {
                count++;
            }
            return count;
        }

        function parseToJson(p: Parser): string {
            return JSON.stringify([p.parseDocument(), p.getErrors()]);
        }

        /** A parser that forgets the failed scan before every lookahead: the old algorithm. */
        function newRescanningParser(input: string): Parser {
            const p = newParser(input);
            const lookahead = p['peekIsOptionalBeforeBrace'].bind(p);
            p['peekIsOptionalBeforeBrace'] = (withinParagraph?: boolean) => {
                p['failedScanStart'] = -1;
                p['failedScanEnd'] = -1;
                return lookahead(withinParagraph);
            };
            return p;
        }

        it('parses 8000 unclosed optional arguments in under 500 ms', () => {
            const input = R`\textbf{` + R`\textit[`.repeat(8000) + '}';
            const p = newParser(input);
            const start = performance.now();
            const doc = p.parseDocument();
            const elapsed = performance.now() - start;

            expect(elapsed).toBeLessThan(500);
            expect(p.getErrors()).toEqual([]);
            const bold = doc.children[0] as CommandNode;
            expect(bold.children).toEqual([new TextNode(R`\textit[`.repeat(8000))]);
        });

        it.each([
            ['the group closes first', R`\textbf{` + R`\textit[`.repeat(2000) + '}'],
            ['the input ends first', R`\textbf{` + R`\textit[`.repeat(2000)],
            ['a "]" without "{" comes first', R`\textbf{` + R`\textit[`.repeat(2000) + '] x}'],
        ])('reads each token a bounded number of times when %s', (_name, input) => {
            const calls = countLexerCalls(() => newParser(input).parseDocument());
            // One pass to parse plus one failed scan; rescanning took ~2000 passes.
            expect(calls).toBeLessThan(3 * tokenCount(input));
        });

        it.each([
            [R`\textbf{\textit[a \textit[b] c] \textit[o]{d}}`, R`<strong>\textit[a \textit[b] c] <em>d</em></strong>`],
            [R`\textbf{\textit[a \textit[b]{c} d}`, '<strong><em>c</em> d</strong>'],
            [R`\textbf{\textit[a] \textit[b]{c} \textit[d}`, R`<strong>\textit[a] <em>c</em> \textit[d</strong>`],
            [R`\textbf{\textit[\textit[\textit[x]{y}}`, '<strong><em>y</em></strong>'],
            [R`\textbf{\textit[\textit[\textit[x] {y}}`, '<strong><em>y</em></strong>'],
            [R`\textbf{\textit[ \textit[ ] \textit[q]{r} \textit[ }`, R`<strong>\textit[ \textit[ ] <em>r</em> \textit[</strong>`],
            [
                R`\textbf{\textit[a \textbf{b \textit[c} \textit[d]{e}} \textit[f]{g}`,
                R`<strong>\textit[a <strong>b \textit[c</strong> <em>e</em></strong> <em>g</em>`,
            ],
        ])('renders mixed valid and invalid optional arguments as before: %s', (input, html) => {
            expect(latexToHtmlBodyOnly(input)).toBe(html);
        });

        it('gives the same parse as rescanning every bracket, on generated inputs', () => {
            const pieces = [
                R`\textit[`, R`\textbf[`, R`\texttt[`, R`\textit{`, R`\href{u}{`, R`\href[`, '[', ']', '{', '}',
                ']{', '] {', 'a', ' ', '\n', '$', R`\}`, R`\\`, '%c\n', R`\begin{verbatim}`, R`\end{verbatim}`,
                R`\begin{lstlisting}[`, R`\item`,
            ];
            // Small fixed-seed generator, so a failure names a reproducible input.
            let seed = 121;
            const next = (n: number): number => {
                // Math.imul keeps the product exact; the high bits are the well-mixed ones
                seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
                return (seed >>> 16) % n;
            };

            let skippedScans = 0;
            for (let i = 0; i < 3000; i++) {
                let input = R`\textbf{`;
                for (let j = next(14); j >= 0; j--) {
                    input += pieces[next(pieces.length)];
                }

                let expected = '';
                const rescanCalls = countLexerCalls(() => {
                    expected = parseToJson(newRescanningParser(input));
                });
                let actual = '';
                const calls = countLexerCalls(() => {
                    actual = parseToJson(newParser(input));
                });

                if (actual !== expected) {
                    throw new Error(`parse differs for ${JSON.stringify(input)}`);
                }
                if (calls < rescanCalls) {
                    skippedScans++;
                }
            }
            // The inputs must reach the remembered range, or this proves nothing
            expect(skippedScans).toBeGreaterThan(100);
        });

        // A \section[short title] scan stops at a blank line; the scan for a
        // nested \textit[ does not, so it must not reuse that failure (#122).
        it('gives the same parse as rescanning when section short titles share the input', () => {
            const pieces = [
                R`\section[`, R`\subsection*[`, R`\section{`, R`\textbf{`, R`\textit[`, R`\texttt[`, R`\href{u}{`,
                '[', ']', '{', '}', ']{', '] {', 'a', ' ', '\n', '\n\n', '\n \n', '$', R`\\`, '%c\n', R`\item`,
            ];
            let seed = 122;
            const next = (n: number): number => {
                seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff;
                return (seed >>> 16) % n;
            };

            let skippedScans = 0;
            let shortTitles = 0;
            for (let i = 0; i < 4000; i++) {
                let input = '';
                for (let j = next(16); j >= 0; j--) {
                    input += pieces[next(pieces.length)];
                }

                let expected = '';
                const rescanCalls = countLexerCalls(() => {
                    expected = parseToJson(newRescanningParser(input));
                });
                // Count the short titles the parser under test finds
                const p = newParser(input);
                const lookahead = p['peekIsOptionalBeforeBrace'].bind(p);
                p['peekIsOptionalBeforeBrace'] = (withinParagraph?: boolean) => {
                    const found = lookahead(withinParagraph);
                    if (found && withinParagraph) {
                        shortTitles++;
                    }
                    return found;
                };
                let actual = '';
                const calls = countLexerCalls(() => {
                    actual = parseToJson(p);
                });

                if (actual !== expected) {
                    throw new Error(`parse differs for ${JSON.stringify(input)}`);
                }
                if (calls < rescanCalls) {
                    skippedScans++;
                }
            }
            // The inputs must reach the remembered range and include short titles that parse
            expect(skippedScans).toBeGreaterThan(100);
            expect(shortTitles).toBeGreaterThan(100);
        });
    });
});
