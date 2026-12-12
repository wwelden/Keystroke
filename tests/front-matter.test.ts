import { analyze, compile, parse, render, tokenize, TokenType } from '../src/index';

const options = { frontMatter: true };

test('metadata is opt-in and raw, with the block excluded from the rendered body', () => {
    const source = '---\n{"title":"Hello"}\n---\n# Body';
    expect(compile(source)).toBe('<hr>\n<p>{&quot;title&quot;:&quot;Hello&quot;}</p>\n<hr>\n<h1>Body</h1>\n');
    expect(parse(source).frontMatter).toBeUndefined();
    const ast = parse(source, options);
    expect(JSON.parse(ast.frontMatter!.raw)).toEqual({ title: 'Hello' });
    expect(render(ast)).toBe('<h1>Body</h1>\n');
    expect(compile(source, options)).toBe(render(ast));
});

test.each(['---\nno closer', 'before\n---\nx\n---', '\n---\nx\n---', '----\nx\n----', '---\nbody\n--- more'])(
    'ordinary rules stay unchanged in %j', source => {
        expect(parse(source, options)).toEqual(parse(source));
        expect(compile(source, options)).toBe(compile(source));
    });

test('CRLF and Unicode offsets stay in the original document', () => {
    const source = '---\r\ntitle: 😀\r\n---\r\n**open';
    const { ast, diagnostics } = analyze(source, options);
    const end = { line: 4, column: 1, offset: source.indexOf('**') };
    expect(ast.frontMatter).toEqual({
        raw: 'title: 😀\r\n',
        range: { start: { line: 1, column: 1, offset: 0 }, end },
    });
    expect(ast.range!.start.offset).toBe(0);
    expect(ast.range!.end.offset).toBe(source.length);
    expect(ast.children[0].range!.start).toEqual(end);
    expect(diagnostics[0].range.start).toEqual(end);
    const tokens = tokenize(source, options);
    expect(tokens[0].type).toBe(TokenType.FRONT_MATTER);
    expect(tokens[0].range).toEqual(ast.frontMatter!.range);
    expect(tokens.map(t => source.slice(t.range!.start.offset, t.range!.end.offset)).join('')).toBe(source);
});

test('metadata cannot define references or open code fences in the body', () => {
    const source = '---\n[id]: /hidden\n[^n]: hidden\n```\n---\n[id] [^n] [ok]\n[ok]: /shown';
    expect(compile(source, options)).toBe('<p>[id] [^n] <a href="/shown">ok</a></p>\n');
});

test('an empty block can close at EOF', () => {
    const ast = parse('---\n---', options);
    expect(ast.frontMatter?.raw).toBe('');
    expect(ast.frontMatter?.range.end).toEqual({ offset: 7, line: 2, column: 4 });
    expect(ast.children).toEqual([]);
});

test('the original single-argument functions still work as array callbacks', () => {
    const documents = ['plain', '---\ntext\n---'];
    expect(documents.map(compile)).toEqual(documents.map(parse).map(render));
    expect(documents.map(analyze).map(result => result.ast)).toEqual(documents.map(parse));
    expect(documents.map(tokenize)[1][0].type).toBe(TokenType.HORIZONTAL_RULE);
});
