import { analyze, compile, parse, TokenType } from '../src/index';

test('renders aligned headers and body cells with inline Markdown', () => {
    const input = 'Name | Qty | Cost\n:--- | :---: | ---:\n| **tea** | 2 | [buy](shop) |';
    expect(compile(input)).toBe(
        '<table>\n<thead>\n<tr><th align="left">Name</th><th align="center">Qty</th><th align="right">Cost</th></tr>\n</thead>\n' +
        '<tbody>\n<tr><td align="left"><b>tea</b></td><td align="center">2</td><td align="right"><a href="shop">buy</a></td></tr>\n</tbody>\n</table>\n');
});

test('escaped pipes and pipes inside code do not split a cell', () => {
    expect(compile('| A | B |\n| --- | --- |\na\\|b | `x|y`')).toContain('<tr><td>a|b</td><td><code>x|y</code></td></tr>');
});

test('pads short rows, drops extra cells and leaves the following line alone', () => {
    const html = compile('A|B\n---|---\n|one|\nx|y|z\nafter');
    expect(html).toContain('<tr><td>one</td><td></td></tr>\n<tr><td>x</td><td>y</td></tr>');
    expect(html.endsWith('</table>\n<p>after</p>\n')).toBe(true);
});

test('header-only tables and adjacent blocks', () => {
    expect(compile('| A |\n| --- |\n# heading | text')).toBe(
        '<table>\n<thead>\n<tr><th>A</th></tr>\n</thead>\n</table>\n<h1>heading | text</h1>\n');
});

test.each(['one | two', 'a|b\n---|---|---', 'a|b\n---|oops', '```\na|b\n---|---\n```', 'a\\|b\n---'])(
    'leaves non-table input alone: %s', input => expect(compile(input)).not.toContain('<table>'));

test('preserves original cell, row, table and diagnostic positions', () => {
    const input = '  a | b\r\n --- | ---\r\n| 😀 | **open |\r\nafter';
    const { ast, diagnostics } = analyze(input);
    const table = ast.children[0];
    expect(table.type).toBe(TokenType.TABLE);
    expect(table.range?.end.offset).toBe(input.indexOf('\r\nafter'));
    const row = table.children[1];
    expect(row.range?.start.line).toBe(3);
    const cell = row.children[1];
    expect(input.slice(cell.range!.start.offset, cell.range!.end.offset)).toBe('**open');
    expect(diagnostics[0].range.start.offset).toBe(input.indexOf('**'));
    expect(parse(input)).toEqual(ast);
});
