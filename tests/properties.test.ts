import * as fc from 'fast-check';
import { Script, createContext } from 'node:vm';
import { compile, parse, render, tokenize, TokenType } from '../src/index';
import { htmlToLatexBodyOnly } from '../src/html/index';
import { latexToHtmlBodyOnly } from '../src/latex/index';

const fragment = fc.constantFrom(
    'a', ' ', '2', '🙂', '中', 'e\u0301', '\0', '\r', '\n', '\r\n', '\t',
    '**', '_', '~~', '^(', '$', '`', '\\', '[', '](', '![', ')', '{', '}',
    '<b>', '</b>', '<li>', '<!--', '>', '&amp;', '\\textbf{', '\\begin{itemize}', '%'
);
const input = fc.tuple(
    fc.array(fragment, { minLength: 1, maxLength: 48 }),
    fc.integer({ min: 0, max: 12 }),
    fc.boolean()
);

const pipelines = [
    { name: 'Markdown', open: '^(', close: ')', convert: compile },
    { name: 'HTML', open: '<b>', close: '</b>', convert: htmlToLatexBodyOnly },
    { name: 'LaTeX', open: '\\textbf{', close: '}', convert: latexToHtmlBodyOnly },
];

it.each(pipelines)('$name handles nested and malformed input deterministically', ({ name, open, close, convert }) => {
    // Jest timers cannot interrupt a synchronous loop. Execute each case
    // under V8's watchdog so fast-check can shrink even a hanging input.
    const context = createContext({ convert, parse, render, tokenize });
    const run = new Script(name === 'Markdown'
        ? '[convert(source), convert(source), render(parse(source)), tokenize(source).map(t => t.type)]'
        : '[convert(source), convert(source)]');
    fc.assert(fc.property(input, ([parts, depth, balanced]) => {
        context.source = open.repeat(depth) + parts.join('') + (balanced ? close.repeat(depth) : '');
        const [first, second, rendered, types] = run.runInContext(context, { timeout: 500 });
        expect(typeof first).toBe('string');
        expect(first).toBe(second);
        if (name === 'Markdown') {
            expect(first).toBe(rendered);
            expect(types.indexOf(TokenType.EOF)).toBe(types.length - 1);
        }
    }), {
        numRuns: 150,
        seed: Number(process.env.FC_SEED ?? 1200),
        path: process.env.FC_PATH,
    });
});
