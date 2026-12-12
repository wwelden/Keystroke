import { analyze, compile, parse, render } from '../src/index';

test('notes follow first use and each reference has a distinct return target', () => {
    const input = 'First[^b] then[^a] again[^B]\n[^a]: Alpha\n[^b]: Beta';
    const html = compile(input);
    expect(html).toContain('<section class="footnotes" aria-label="Footnotes">');
    expect(html.indexOf('Beta')).toBeLessThan(html.indexOf('Alpha'));
    expect(html.match(/href="#fn-1"/g)).toHaveLength(2);
    expect(html.match(/id="fn-1"/g)).toHaveLength(1);
    for (const id of ['1-1', '1-2', '2-1']) {
        expect(html).toContain(`id="fnref-${id}"`);
        expect(html).toContain(`href="#fnref-${id}" aria-label="Back to reference ${id.replace('-', '.')}"`);
    }
    expect(render(parse(input))).toBe(html);
});

test('first definition wins and unused definitions stay hidden', () => {
    const html = compile('[^n]: First\n[^N]: Duplicate\n[^unused]: Hidden\nSee[^n]');
    expect(html).toContain('First');
    expect(html).not.toMatch(/Duplicate|Hidden/);
});

test('multiline notes preserve formatting, CRLF positions and diagnostics', () => {
    const input = 'A[^n]\r\n[^n]: **strong**\r\n    second\r\n\t**unfinished\r\nafter';
    const { ast, diagnostics } = analyze(input);
    expect(render(ast)).toContain('<b>strong</b><br>\nsecond<br>\n**unfinished');
    expect(render(ast)).toContain('after</p>\n<section');
    expect(diagnostics[0].range.start.offset).toBe(input.indexOf('**unfinished'));
});

test('unresolved, escaped and code references do not create notes', () => {
    expect(compile('A[^missing]')).toBe('<p>A[^missing]</p>\n');
    const html = compile('```\n[^x]: hidden\n```\n[^x] `[^a]` \\[^a]\n[^a]: unused');
    expect(html).not.toContain('footnotes');
    expect(html).toContain('<code>[^a]</code>');
});

test('table and prose references share numbering, even with cyclic notes', () => {
    const html = compile('| x |\n| --- |\n| [^n] |\nagain[^n]\n[^n]: nested[^m]\n[^m]: cycle[^n]');
    expect(html.match(/<li id="fn-/g)).toHaveLength(2);
    expect(html).toContain('href="#fnref-1-3"');
});
