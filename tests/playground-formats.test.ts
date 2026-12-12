import { convert } from '../src/web';
import { DRAFT_KEY, loadPlayground } from './playground';

test('defaults to Markdown proof and reverses a conflicting route without dropping pending edits', () => {
    const page = loadPlayground({ draft: 'old' });
    expect(page.el('input-format').value).toBe('markdown');
    expect(page.el('output-format').value).toBe('html');
    expect(page.el('source-output').hidden).toBe(true);
    page.typeWithoutFrame('<h2>New</h2>');
    page.changeFormat('input', 'html');
    expect(page.el('output-format').value).toBe('markdown');
    expect(page.el('output-format').options).toContainEqual({ value: 'html', disabled: true });
    expect(page.el('source-output').textContent).toBe('## New');
    expect(page.el('preview').hidden).toBe(true);
    expect(page.storage.getItem(DRAFT_KEY)).toBe('<h2>New</h2>');
    expect(page.hasPendingFrame()).toBe(false);
    page.changeFormat('input', 'markdown');
    expect(page.editor.value).toBe('<h2>New</h2>');
    expect(page.el('preview').hidden).toBe(false);
    expect(page.el('source-output').textContent).toBe('');
});

test('source is text, including markup in code, and switching works with storage blocked', () => {
    const page = loadPlayground({ blocked: true });
    page.changeFormat('input', 'html');
    page.type('<pre>&lt;img src=x&gt;</pre>');
    expect(page.el('highlight').innerHTML).not.toContain('<pre>');
    expect(page.el('source-output').textContent).toContain('<img src=x>');
    expect(page.el('source-output').htmlWrites).toBe(0);
    page.changeFormat('output', 'latex');
    expect(page.el('source-output').textContent).toBe(convert(page.editor.value, { from: 'html', to: 'latex' }));
    page.changeFormat('input', 'latex');
    expect(page.el('output-format').value).toBe('html');
    page.type(String.raw`\section{Title}`);
    page.changeFormat('output', 'markdown');
    expect(page.el('source-output').textContent).toBe('# Title');
    expect(page.saveState.textContent).toContain('Couldn’t save');
});

test('switching closes the Markdown inspector and gates its keyboard shortcut', () => {
    const page = loadPlayground({ draft: '**unfinished' });
    const shortcut = { key: '.', ctrlKey: true, preventDefault: jest.fn() };
    page.keydown(shortcut);
    expect(page.el('hood-toggle').attributes.get('aria-expanded')).toBe('true');
    page.changeFormat('output', 'latex');
    page.keydown(shortcut);
    expect(page.el('hood-toggle').attributes.get('aria-expanded')).toBe('false');
    expect(page.el('diagnostics').hidden).toBe(true);
    expect(page.el('cheat-toggle').hidden).toBe(false);
    page.changeFormat('input', 'html');
    expect(page.el('cheat-toggle').hidden).toBe(true);
    page.changeFormat('input', 'markdown');
    page.changeFormat('output', 'html');
    page.keydown({ ...shortcut, ctrlKey: false, metaKey: true });
    expect(shortcut.preventDefault).toHaveBeenCalledTimes(2);
    expect(page.el('diagnostics').hidden).toBe(false);
});

test('failed conversions clear stale output, escape errors and recover on the next edit', () => {
    const page = loadPlayground({ draft: 'initial', failParseOf: 'bad' });
    page.changeFormat('output', 'latex');
    const error = page.el('conversion-error');
    const output = page.el('source-output');
    expect(output.textContent).toContain('initial');
    page.type('bad');
    expect(error.hidden).toBe(false);
    expect(error.innerHTML).toContain('&lt;b&gt;');
    expect(output.textContent).toBe('');
    page.type('# Good');
    expect(error.hidden).toBe(true);
    expect(output.textContent).toContain('\\section{Good}');
});
