import { DRAFT_KEY, loadPlayground } from './playground';

test('explicit sharing includes the current Unicode edit and both formats', () => {
    const page = loadPlayground();
    page.changeFormat('input', 'html');
    page.changeFormat('output', 'latex');
    const source = '<b>東京 🌱</b>\n100% & #?:+';
    page.typeWithoutFrame(source);
    const link = page.el('share-link');
    expect(link.value).toBe('');
    page.el('share').dispatch('click');
    expect(link.value).toBe('https://example.org/#ks=1:html:latex:' + encodeURIComponent(source));
    const opened = loadPlayground({ hash: new URL(link.value).hash, draft: 'private' });
    expect(opened.editor.value).toBe(source);
    expect(opened.el('input-format').value).toBe('html');
    expect(opened.el('output-format').value).toBe('latex');
    expect(opened.el('source-output').textContent).toContain('東京');
    opened.type('temporary');
    expect(opened.storage.getItem(DRAFT_KEY)).toBe('private');
    opened.el('leave-example').dispatch('click');
    expect(opened.editor.value).toBe('private');
    expect(opened.el('output-format').value).toBe('html');
});

test.each(['2:markdown:html:x', '1:html:html:x', '1:other:latex:x', '1:markdown:html:%FF',
    '1:html:latex:%', '1:markdown:html:' + 'a'.repeat(16384)])('rejects invalid fragment %# before rendering', payload => {
    const page = loadPlayground({ hash: '#ks=' + payload, draft: 'safe' });
    expect(page.editor.value).toBe('safe');
    expect(page.el('share-message').textContent).toContain('Cannot open');
    expect(page.parser.analyses).toBe(1);
});

test('oversized encoded links clear any previous copyable URL', () => {
    const page = loadPlayground({ draft: '' });
    page.el('share').dispatch('click');
    expect(page.el('share-link').value).toContain('#ks=1:markdown:html:');
    page.type('🌱'.repeat(1500));
    page.el('share').dispatch('click');
    expect(page.el('share-link').value).toBe('');
    expect(page.el('copy-link').disabled).toBe(true);
});

test('shared markup stays escaped and remote images are blocked in the proof', () => {
    const source = '<script>alert(1)</script> ![image](https://example.org/image)';
    const page = loadPlayground({ hash: '#ks=1:markdown:html:' + encodeURIComponent(source) });
    page.toggleHood();
    expect(page.html.textContent).toContain('&lt;script&gt;');
    expect(page.el('highlight').innerHTML).not.toContain('<script>');
    expect(page.el('preview').srcdoc).toContain("img-src 'none'");
    page.type('example edit');
    expect(page.storage.getItem(DRAFT_KEY)).toBeNull();
});

test('same-tab navigation preserves a pending draft even with storage blocked', () => {
    const page = loadPlayground({ blocked: true });
    page.typeWithoutFrame('local');
    page.navigate('#ks=1:markdown:html:');
    expect(page.editor.value).toBe('');
    page.navigate('#ks=1:latex:markdown:second');
    expect(page.editor.value).toBe('second');
    page.navigate('');
    expect(page.editor.value).toBe('local');
    expect(page.el('preview').srcdoc).not.toContain("img-src 'none'");
});

test('removes image URLs before attaching shared content, while keeping the compiled source', () => {
    const page = loadPlayground({ hash: '#ks=1:markdown:html:' + encodeURIComponent('![alt](https://example.org/photo)') });
    const removeAttribute = jest.fn();
    const content = { querySelectorAll: () => [{ removeAttribute }] };
    const template = { innerHTML: '', content };
    const replaceChildren = jest.fn(() => {
        expect(removeAttribute).toHaveBeenCalledWith('src');
        expect(removeAttribute).toHaveBeenCalledWith('srcset');
    });
    const preview = page.el('preview');
    Object.assign(preview, { contentDocument: {
        getElementById: () => ({}),
        addEventListener() {},
        fonts: { ready: Promise.resolve() },
        createElement: () => template,
        body: { replaceChildren },
    } });
    preview.dispatch('load');
    expect(template.innerHTML).toContain('https://example.org/photo');
    expect(replaceChildren).toHaveBeenCalledWith(content);
    page.toggleHood();
    expect(page.html.textContent).toBe(template.innerHTML);
});
