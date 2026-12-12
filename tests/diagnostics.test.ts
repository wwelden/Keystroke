import { analyze, compile, Lexer, parse, Parser, render } from '../src/index';

test('an unmatched bold warning spans the opener in the original source', () => {
    const input = 'ok\r\n😀 **unfinished';
    const { ast, diagnostics } = analyze(input);
    expect(diagnostics).toEqual([{
        severity: 'warning',
        message: 'Unmatched ** for bold text',
        range: {
            start: { line: 2, column: 4, offset: 7 },
            end: { line: 2, column: 6, offset: 9 },
        },
    }]);
    expect(ast).toEqual(parse(input));
    expect(render(ast)).toBe(compile(input));
});

test('reports warnings in source order even when inner code recovers first', () => {
    const input = '**open `code\n~~open\n**valid**';
    const { ast, diagnostics } = analyze(input);
    expect(diagnostics.map(({ range }) => input.slice(range.start.offset, range.end.offset)))
        .toEqual(['**', '`', '~~']);
    expect(render(ast)).toContain('<b>valid</b>');
    const parser = new Parser(new Lexer(input));
    parser.parse();
    expect(parser.getErrors()).toEqual([
        'Unmatched ` for inline code', 'Unmatched ** for bold text', 'Unmatched ~~ for strikethrough text',
    ]);
});

test('valid input returns an AST with no warnings from a single parse', () => {
    const spy = jest.spyOn(Parser.prototype, 'parse');
    try {
        const { ast, diagnostics } = analyze('**valid** and `**`');
        expect(spy).toHaveBeenCalledTimes(1);
        expect(diagnostics).toEqual([]);
        expect(render(ast)).toBe('<p><b>valid</b> and <code>**</code></p>\n');
    } finally {
        spy.mockRestore();
    }
});
