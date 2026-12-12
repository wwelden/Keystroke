import { convert, compile, parse } from '../src/web';
import { DRAFT_KEY, loadPlayground } from './playground';

test('downloads the latest Unicode HTML before the animation frame and releases the URL', async () => {
    const page = loadPlayground({ draft: 'old' });
    const input = '# Café 東京 🌱';
    page.typeWithoutFrame(input);
    page.el('download-output').dispatch('click');
    expect(page.hasPendingFrame()).toBe(false);
    expect(page.urls.size).toBe(0);
    const [{ filename, blob }] = page.downloads;
    expect(filename).toBe('keystroke.html');
    expect(blob.type).toBe('text/html;charset=utf-8');
    expect(await blob.text()).toBe(compile(input));
    expect(page.editor.value).toBe(input);
    expect(page.storage.getItem(DRAFT_KEY)).toBe(input);
});

test('AST JSON reflects an immediate edit and leaves the saved draft behind a sample intact', async () => {
    const page = loadPlayground({ draft: 'saved' });
    page.pick('tour');
    page.toggleHood();
    const text = '**Résumé** and $x$';
    page.typeWithoutFrame(text);
    page.el('download-ast').dispatch('click');
    const [{ filename, blob }] = page.downloads;
    expect(filename).toBe('keystroke.ast.json');
    expect(blob.type).toBe('application/json;charset=utf-8');
    expect(JSON.parse(await blob.text())).toEqual(JSON.parse(JSON.stringify(parse(text))));
    expect(page.editor.value).toBe(text);
    expect(page.storage.getItem(DRAFT_KEY)).toBe('saved');
});

test('empty input can export an empty fragment and a valid empty tree', async () => {
    const page = loadPlayground({ draft: '' });
    page.el('download-output').dispatch('click');
    page.el('download-ast').dispatch('click');
    expect(page.downloads[0].blob.size).toBe(0);
    expect(JSON.parse(await page.downloads[1].blob.text())).toMatchObject({ children: [] });
});

test('uses the selected converter and disables stale tree downloads', async () => {
    const draft = '# Niño';
    const page = loadPlayground({ draft });
    page.changeFormat('output', 'latex');
    expect(page.el('download-ast').disabled).toBe(true);
    page.el('download-ast').dispatch('click');
    page.el('download-output').dispatch('click');
    const latex = page.downloads[0];
    expect(latex.filename).toBe('keystroke.tex');
    expect(await latex.blob.text()).toBe(convert(draft, { from: 'markdown', to: 'latex' }));
    page.changeFormat('input', 'latex');
    page.type(await latex.blob.text());
    page.changeFormat('output', 'markdown');
    page.el('download-output').dispatch('click');
    expect(page.downloads[1].filename).toBe('keystroke.md');
    expect(await page.downloads[1].blob.text()).toBe(draft);
});

test('failed compilation never downloads an error or previous result and recovers on edit', () => {
    const page = loadPlayground({ draft: 'ok', failParseOf: 'bad' });
    const output = page.el('download-output');
    page.typeWithoutFrame('bad');
    output.dispatch('click');
    expect(output.disabled).toBe(true);
    expect(page.el('download-ast').disabled).toBe(true);
    page.changeFormat('output', 'latex');
    expect(output.disabled).toBe(true);
    expect(page.el('conversion-error').textContent).toContain('Conversion failed');
    expect(page.downloads).toHaveLength(0);
    page.type('fixed');
    expect(output.disabled).toBe(false);
    output.dispatch('click');
    expect(page.downloads).toHaveLength(1);
});
