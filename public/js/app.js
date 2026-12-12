(function () {
    const SAMPLES = {
        tour: `# Keystroke

A **Markdown compiler** written in _TypeScript_.

## Text Formatting
**Bold text**
*Italic text*
~~Strikethrough~~
\`inline code\`

## Lists
- A hand-written lexer
- A recursive-descent parser
- [x] Render to HTML
- [ ] Ordered lists that keep their numbering

## Links
[Keystroke on GitHub](https://github.com/wwelden/Keystroke)

## Blockquotes
> Programs must be written for people to read.

---

### Math
$1+2+3=6$
$x^2 + y~1$
`,
        math: `# Math Expressions

Wrap math in dollar signs. Use ^ for superscript and ~ for subscript.

$a^2 + b^2 = c^2$

$x~1 + x~2$

$e^(i*pi) + 1 = 0$
`,
        lists: `## Lists
- Item 1
- Item 2
- Item 3

## Checklist
- [ ] Write the lexer
- [x] Write the parser
- [x] Render to HTML
`,
    };
    const SAMPLE_NAMES = { tour: 'feature tour', math: 'math sample', lists: 'lists sample' };

    // The proof is typeset with the page's palette. Colors come in as CSS variables
    // (see previewVars) so the proof follows the light/dark theme.
    const PREVIEW_CSS = `
        @import url('https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;1,6..72,400&family=DM+Mono&display=swap');
        body { font: 18px/1.6 "Newsreader", Georgia, serif; color: var(--ink); background: var(--sheet);
               margin: 0 auto; padding: 22px 44px 80px; max-width: 640px; font-optical-sizing: auto; }
        h1 { font-size: 2.3em; font-weight: 500; line-height: 1.08; letter-spacing: -.02em; margin: .2em 0 .5em; }
        h2 { font: 400 .72em "DM Mono", monospace; letter-spacing: .16em; text-transform: uppercase;
             color: var(--accent); margin: 1.8em 0 .5em; }
        h3 { font-size: 1.25em; font-style: italic; font-weight: 400; margin: 1.2em 0 .2em; }
        h4, h5, h6 { font-size: 1em; font-weight: 600; margin: 1em 0 .2em; }
        p { margin: 0 0 1em; }
        code { font-family: "DM Mono", monospace; font-size: .78em; background: var(--code);
               padding: .12em .4em; border-radius: 3px; }
        pre code { display: block; padding: 1em; overflow-x: auto; }
        a { color: var(--ink); text-decoration-color: var(--accent); text-underline-offset: 3px; }
        blockquote { font-size: 1.25em; font-style: italic; line-height: 1.4; margin: .6em 0;
                     padding: 0 0 0 .8em; border-left: 2px solid var(--accent); color: var(--ink-2); }
        hr { border: 0; text-align: center; margin: 1.6em 0; }
        hr::after { content: "⁂"; color: var(--ink-3); letter-spacing: .4em; }
        ul, ol { padding-left: 1.2em; margin: .2em 0; }
        li { margin: .15em 0; }
        li::marker { color: var(--ink-3); }
        input[type=checkbox] { accent-color: var(--accent); margin-right: .35em; }
        .math { font-style: italic; }
        .compile-error { color: var(--danger); font: 14px/1.5 "DM Mono", monospace; }
    `;
    const PREVIEW_VARS = ['--ink', '--ink-2', '--ink-3', '--sheet', '--accent', '--code', '--danger'];

    const $ = id => document.getElementById(id);
    const root = document.documentElement;
    const body = document.body;
    const editor = $('editor');
    const highlightEl = $('highlight');
    const preview = $('preview');
    const inputFormat = $('input-format');
    const outputFormat = $('output-format');
    const sourceOutput = $('source-output');
    const conversionError = $('conversion-error');
    const downloadOutput = $('download-output');
    const downloadAst = $('download-ast');
    const formats = { markdown: 'Markdown', html: 'HTML', latex: 'LaTeX' };
    let from = 'markdown';
    let to = 'html';
    const inspectingMarkdown = () => from === 'markdown' && to === 'html';
    const sample = $('sample');
    const stats = $('stats');
    const saveState = $('save-state');
    const sourceName = $('source-name');
    const pageCount = $('page-count');
    const manuscript = $('manuscript');
    const proof = $('proof');
    const hood = $('hood');
    const hoodToggle = $('hood-toggle');
    const cheat = $('cheat');
    const cheatToggle = $('cheat-toggle');
    const themeButton = $('theme');
    const modeButtons = document.querySelectorAll('.seg button');

    function escapeHtml(s) {
        return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function setText(el, text) {
        if (el.textContent !== text) el.textContent = text;
    }

    // Insert text at the selection through the browser's editing commands so ⌘Z can undo it.
    // Fires an input event, which recompiles.
    function insertText(text) {
        editor.focus();
        if (!document.execCommand('insertText', false, text)) {
            editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
            editor.dispatchEvent(new Event('input'));
        }
    }

    // Keyboard users get a focus ring and the Tab hint on the editor; pointer users don't.
    document.addEventListener('keydown', e => { if (e.key === 'Tab') body.classList.add('keyboard'); }, true);
    document.addEventListener('pointerdown', () => body.classList.remove('keyboard'), true);

    // ── Source highlighting ────────────────────────────────────────
    // A display-only approximation of the syntax, drawn under a transparent textarea.
    const hlMark = s => `<span class="hl-m">${s}</span>`;
    const hlPair = (hold, inner, mark, text) => hold(hlMark(mark) + inner(text) + hlMark(mark));
    const hlEm = mark => (hold, inner, before, text) => before + hold(`${hlMark(mark)}<em>${inner(text)}</em>${hlMark(mark)}`);
    // The kinds of inline mark, in the order they claim text, each with what it writes.
    // `inner` highlights the text inside a mark; code, math and link addresses are written as typed.
    const HL_KINDS = [
        [/\0/g, hold => hold('\0')],  // a NUL that was typed, so that every other NUL is a placeholder's
        [/(`[^`]+`)/g, (hold, inner, code) => hold(`<span class="hl-c">${code}</span>`)],
        [/(\$[^$]+\$)/g, (hold, inner, math) => hold(`<span class="hl-x">${math}</span>`)],
        [/\[([^\]]+)\]\(([^)]+)\)/g, (hold, inner, text, url) =>
            hold(`${hlMark('[')}${inner(text)}${hlMark('](')}<span class="hl-u">${url}</span>${hlMark(')')}`)],
        [/(\*\*)(.+?)\1/g, hlPair],
        [/(~~)(.+?)\1/g, hlPair],
        [/(^|[^*])\*([^*]+)\*/g, hlEm('*')],
        [/(^|[^\w])_([^_]+)_(?!\w)/g, hlEm('_')],
    ];

    // Marks up escaped text one kind of mark at a time. Each mark found is taken out of the
    // text, leaving a numbered placeholder between two NULs, and put back at the end. So a
    // later pattern never reads the tags an earlier one wrote and can't start or end inside
    // its mark: it matches around the whole mark, or within the text inside it, or not at all.
    function highlightInline(s) {
        const held = [];
        const hold = html => `\0${held.push(html) - 1}\0`;
        // The text inside a mark is searched for the kinds after the mark's own: the kinds
        // before it are already taken out, and it can't hold another of its own.
        const search = (text, first) => HL_KINDS.slice(first).reduce((rest, [pattern, write], n) =>
            rest.replace(pattern, (match, ...groups) => write(hold, inside => search(inside, first + n + 1), ...groups)), text);
        const restore = text => text.replace(/\0(\d+)\0/g, (placeholder, n) => restore(held[n]));
        return restore(search(s, 0));
    }

    function highlightLine(line) {
        const l = escapeHtml(line);
        if (/^#{1,6} /.test(line)) return l.replace(/^(#+ )(.*)$/, '<span class="hl-m">$1</span><span class="hl-h">$2</span>');
        if (/^&gt; /.test(l)) return l.replace(/^(&gt; )(.*)$/, '<span class="hl-m">$1</span><span class="hl-q">$2</span>');
        if (/^-{3,}\s*$/.test(line)) return `<span class="hl-m">${l}</span>`;
        const list = /^(\s*)(- \[[ xX]\] |[-*] |\d+\. )/.exec(l);
        if (!list) return highlightInline(l);
        return list[1] + hlMark(list[2]) + highlightInline(l.slice(list[0].length));
    }

    function renderHighlight() {
        // The trailing newline keeps the overlay as tall as the textarea when the text ends in one.
        if (from !== 'markdown') highlightEl.textContent = editor.value + '\n';
        else highlightEl.innerHTML = editor.value.split('\n').map(highlightLine).join('\n') + '\n';
        highlightEl.scrollTop = editor.scrollTop;
    }
    editor.addEventListener('scroll', () => { highlightEl.scrollTop = editor.scrollTop; });

    // ── Proof ──────────────────────────────────────────────────────
    // Keep scripts disabled even if escaping regresses. The parent needs
    // allow-same-origin to update the proof in place and preserve scrolling.
    let proofReady = false;
    let proofHtml = '';

    function proofDoc() {
        const doc = proofReady && preview.contentDocument;
        return doc && doc.getElementById('vars') ? doc : null;
    }

    function previewVars() {
        const cs = getComputedStyle(root);
        const vars = PREVIEW_VARS.map(v => `${v}: ${cs.getPropertyValue(v).trim()}`).join('; ');
        return `:root { color-scheme: ${cs.colorScheme}; ${vars} }`;
    }

    // A rough page count for the proof label, at US Letter height (11in × 96px).
    function updatePageCount() {
        const doc = proofDoc();
        if (preview.hidden || !doc || preview.clientWidth === 0) return;
        const pages = Math.max(1, Math.ceil(doc.body.scrollHeight / 1056));
        setText(pageCount, `≈ ${pages} page${pages === 1 ? '' : 's'}`);
    }

    // The palette only changes with the theme, so this runs on load and theme
    // changes rather than on every keystroke.
    function syncProofVars() {
        const doc = proofDoc();
        if (doc) doc.getElementById('vars').textContent = previewVars();
    }

    function writeProof() {
        const doc = proofDoc();
        if (!doc) return;
        if (sharedExample) {
            // Template contents stay inert even while the iframe is navigating.
            // Leave the compiled HTML unchanged for inspection and download.
            const template = doc.createElement('template');
            template.innerHTML = proofHtml;
            for (const image of template.content.querySelectorAll('img')) {
                image.removeAttribute('src');
                image.removeAttribute('srcset');
            }
            doc.body.replaceChildren(template.content);
        } else {
            doc.body.innerHTML = proofHtml;
        }
        updatePageCount();
    }

    preview.addEventListener('load', () => {
        proofReady = true;
        const doc = proofDoc();
        if (!doc) return;
        // Scripts can't run in the frame, so the page handles its links and shortcuts.
        doc.addEventListener('click', e => {
            const link = e.target.closest('a[href]');
            if (!link) return;
            e.preventDefault();
            if (/^https?:$/.test(link.protocol)) window.open(link.href, '_blank', 'noopener');
        });
        doc.addEventListener('keydown', handleShortcut);
        doc.fonts.ready.then(updatePageCount);
        syncProofVars();
        writeProof();
    });
    new ResizeObserver(updatePageCount).observe(preview);
    function initProof(shared) {
        proofReady = false;
        const policy = shared ? `<meta http-equiv="Content-Security-Policy" content="img-src 'none'">` : '';
        preview.srcdoc = `<!DOCTYPE html><html><head>${policy}<style id="vars"></style><style>${PREVIEW_CSS}</style></head><body></body></html>`;
    }

    // ── Under the hood ─────────────────────────────────────────────
    // Flat rows keep the DOM shallow even for deeply nested lists. The
    // count includes collapsed descendants, excluding spaces and newlines.
    const astOut = $('ast-out');
    let astEntries = [];
    let currentRow = null;

    function astLines(root) {
        astEntries = [];
        const lines = [];
        const pending = [{ node: root, depth: 0 }];
        while (pending.length) {
            const { node, depth, parent } = pending.pop();
            const index = astEntries.length;
            astEntries.push({ range: node.range, parent });
            const children = (node.children || []).filter(child =>
                child.type !== 'SPACE' && child.type !== 'NEWLINE');
            if (node.footnotes) children.push(...node.footnotes);
            for (let i = children.length - 1; i >= 0; i--) {
                pending.push({ node: children[i], depth: depth + 1, parent: index });
            }
            const raw = String(node.text || node.value || '');
            const value = raw.split(/[\n\r\u2028\u2029]/).map(line => line.trim())
                .filter(Boolean).join(' ').slice(0, 48);
            const preview = value ? ' ' + escapeHtml(value) : '';
            const title = raw !== value ? ` title="${escapeHtml(raw)}"` : '';
            const count = children.length;
            const label = `${node.type} ${value}, ${count} ${count === 1 ? 'child' : 'children'}`;
            const toggle = count ? `<button class="ast-toggle" type="button" aria-expanded="true" aria-label="${escapeHtml(label)}"></button>` : '';
            const indent = Math.min(depth, 12);
            const badge = count ? ` data-count="${count}"` : '';
            lines.push(`<div class="ast-row" data-depth="${depth}" style="--depth:${indent}">${toggle}` +
                `<button class="ast-source" type="button" data-index="${index}"${badge}${title}>` +
                `${'  '.repeat(indent)}<b>${escapeHtml(node.type)}</b>${preview}\n</button></div>`);
        }
        return lines;
    }

    function setBranch(button, expand) {
        button.setAttribute('aria-expanded', String(expand));
        const branch = button.parentElement;
        const depth = Number(branch.dataset.depth);
        let collapsedAt = Infinity;
        for (let row = branch.nextElementSibling; row; row = row.nextElementSibling) {
            const level = Number(row.dataset.depth);
            if (level <= depth) break;
            row.hidden = !expand || level > collapsedAt;
            if (!row.hidden) collapsedAt = row.firstElementChild.getAttribute('aria-expanded') === 'false' ? level : Infinity;
        }
    }

    function markRow(row) {
        currentRow?.removeAttribute('aria-current');
        currentRow = row;
        row?.setAttribute('aria-current', 'true');
    }

    function syncCaret() {
        if (!isOpen('hood') || hoodShown.md !== editor.value || document.activeElement !== editor) return;
        const start = editor.selectionStart;
        const end = editor.selectionEnd;
        let best = -1;
        let size = Infinity;
        for (let i = 0; i < astEntries.length; i++) {
            const range = astEntries[i].range;
            if (!range) continue;
            const from = range.start.offset, to = range.end.offset;
            // Use half-open ranges except for a caret at the end of the document.
            if (from > start || to < end || (to === start && start !== editor.value.length)) continue;
            if (to - from <= size) {
                best = i;
                size = to - from;
            }
        }
        const row = astOut.children[best];
        if (!row || row === currentRow && !row.hidden) return;
        if (row.hidden) {
            const ancestors = [];
            for (let i = astEntries[best].parent; i !== undefined; i = astEntries[i].parent) {
                ancestors.push(astOut.children[i].firstElementChild);
            }
            for (const button of ancestors.reverse()) {
                if (button.getAttribute('aria-expanded') === 'false') setBranch(button, true);
            }
        }
        markRow(row);
        row.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }

    // The highlight overlay and textarea share wrapping and font metrics.
    // Measure the requested offset there so even wrapped lines scroll correctly.
    function revealSource(start) {
        const walker = document.createTreeWalker(highlightEl, NodeFilter.SHOW_TEXT);
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
            if (start >= text.length) {
                start -= text.length;
                continue;
            }
            const caret = document.createRange();
            caret.setStart(text, start);
            caret.collapse(true);
            const top = caret.getBoundingClientRect().top - highlightEl.getBoundingClientRect().top;
            editor.scrollTop = highlightEl.scrollTop + top - 20;
            break;
        }
    }

    astOut.addEventListener('click', event => {
        const toggle = event.target.closest('.ast-toggle');
        if (toggle) return setBranch(toggle, toggle.getAttribute('aria-expanded') !== 'true');
        const button = event.target.closest('.ast-source');
        if (!button || hoodShown.md !== editor.value) return;
        const range = astEntries[button.dataset.index]?.range;
        if (!range) return;
        markRow(button.parentElement);
        selectSource(range);
    });

    function selectSource(range) {
        if (body.dataset.mode === 'proof') {
            chosenMode = 'write';
            applyMode();
        }
        if (isOpen('hood') && (narrow.matches || hood.getBoundingClientRect().top < editor.getBoundingClientRect().top + 60)) {
            setOpen('hood', false);
        }
        editor.focus({ preventScroll: true });
        editor.setSelectionRange(range.start.offset, range.end.offset);
        revealSource(range.start.offset);
    }
    editor.addEventListener('selectionchange', syncCaret);
    editor.addEventListener('select', syncCaret);
    editor.addEventListener('click', syncCaret);
    editor.addEventListener('keyup', syncCaret);

    // Long streams are shown a page at a time so typing stays responsive.
    // When tokens are hidden the panel says so and offers to show the rest.
    // Editing the text goes back to the first page.
    const TOKEN_PAGE = 5000;
    let tokenLimit = TOKEN_PAGE;
    let tokenSource = null;
    let tokenList = [];  // the shown stream for tokenSource, kept so "Show more" doesn't lex again

    function renderTokens(md) {
        if (md !== tokenSource) {
            tokenList = Keystroke.tokenize(md).filter(t => t.type !== 'SPACE' && t.type !== 'NEWLINE');
            tokenSource = md;
            tokenLimit = TOKEN_PAGE;
        }
        const out = $('tokens-out');
        const tokens = tokenList;
        const shown = Math.min(tokens.length, tokenLimit);
        let html = tokens.slice(0, shown).map(t =>
            `<span class="token" title="${escapeHtml(JSON.stringify(t.literal))}"><b>${escapeHtml(t.type)}</b>` +
            `${t.type === 'TEXT' ? ' ' + escapeHtml(t.literal) : ''}</span>`
        ).join('');
        if (shown < tokens.length) {
            const total = tokens.length.toLocaleString();
            const note = `Showing the first ${shown.toLocaleString()} of ${total} tokens.`;
            const more = Math.min(TOKEN_PAGE, tokens.length - shown).toLocaleString();
            html = `<p class="token-note">${note} The rest are hidden below.</p>` + html +
                `<p class="token-note">${note} ` +
                `<button type="button" data-tokens="more">Show ${more} more</button> ` +
                `<button type="button" data-tokens="all">Show all ${total}</button></p>`;
        }
        out.innerHTML = html;
        $('tokens-count').textContent = tokens.length.toLocaleString();
    }

    $('tokens-out').addEventListener('click', e => {
        const button = e.target.closest('button[data-tokens]');
        if (!button) return;
        const which = button.dataset.tokens;
        tokenLimit = which === 'all' ? Infinity : tokenLimit + TOKEN_PAGE;
        renderTokens(tokenSource);
        // The clicked button was replaced; keep focus nearby for keyboard users.
        const out = $('tokens-out');
        (out.querySelector(`button[data-tokens="${which}"]`) || out.closest('[tabindex]') || out).focus();
    });

    // The AST from the last compile, so the drawer doesn't parse the same text again.
    let lastParse = { md: null, ast: null, diagnostics: [], error: null };

    function parseFor(md) {
        if (lastParse.md === md) {
            if (lastParse.error) throw lastParse.error;
            return lastParse.ast;
        }
        return Keystroke.parse(md);
    }

    // The text and HTML the panes show now. The drawer renders on every open and
    // on every compile while open; panes whose input is unchanged keep their nodes
    // instead of being rebuilt. "Show more" re-renders the tokens on its own.
    // A render that failed is not remembered, so the next one tries again.
    const hoodShown = { md: null, html: null };

    function renderHood(md, html) {
        if (md !== hoodShown.md) {
            hoodShown.md = null;
            markRow(null);
            astEntries = [];
            try {
                renderTokens(md);
                const lines = astLines(parseFor(md));
                $('ast-out').innerHTML = lines.join('');
                $('ast-count').textContent = lines.length;
                hoodShown.md = md;
                syncCaret();
            } catch (err) {
                $('ast-out').textContent = `Could not parse: ${err}`;
            }
        }
        if (html !== hoodShown.html) {
            $('html-out').textContent = html;
            $('html-count').textContent = `${html.length} B`;
            hoodShown.html = html;
        }
    }

    // Ranges are ordered UTF-16 offsets. Walk the syntax overlay once and
    // wrap only text, even when a delimiter crosses highlight spans.
    function markDiagnostics(diagnostics) {
        if (!diagnostics.length) return;
        const walker = document.createTreeWalker(highlightEl, NodeFilter.SHOW_TEXT);
        const pieces = [];
        let offset = 0, index = 0;
        for (let text = walker.nextNode(); text && index < diagnostics.length; text = walker.nextNode()) {
            const limit = offset + text.length;
            while (index < diagnostics.length) {
                const { start, end } = diagnostics[index].range;
                if (start.offset >= limit) break;
                const from = Math.max(0, start.offset - offset);
                const to = Math.min(text.length, end.offset - offset);
                if (from < to) pieces.push({ text, from, to });
                if (end.offset > limit) break;
                index++;
            }
            offset = limit;
        }
        // Split from the end so earlier offsets in the same node remain valid.
        for (const { text, from, to } of pieces.reverse()) {
            if (to < text.length) text.splitText(to);
            const part = from ? text.splitText(from) : text;
            const mark = document.createElement('mark');
            part.replaceWith(mark);
            mark.append(part);
        }
    }

    const diagnosticList = $('diagnostics');
    function showDiagnostics(diagnostics) {
        const count = diagnostics.length;
        const html = diagnostics.map(({ severity, message, range }, i) =>
            `<button type="button" data-diagnostic="${i}"><b>${escapeHtml(severity)}</b>` +
            `<span>Line ${range.start.line}, column ${range.start.column}</span>${escapeHtml(message)}</button>`
        ).join('');
        if (diagnosticList.innerHTML !== html) diagnosticList.innerHTML = html;
        diagnosticList.hidden = !count;
        setText($('diagnostic-status'), count ? `${count} Markdown warning${count === 1 ? '' : 's'}` : '');
        markDiagnostics(diagnostics);
    }

    diagnosticList.addEventListener('click', event => {
        const button = event.target.closest('button[data-diagnostic]');
        if (!button || editor.value !== lastParse.md) return;
        const diagnostic = lastParse.diagnostics[button.dataset.diagnostic];
        if (diagnostic) selectSource(diagnostic.range);
    });

    // ── Compile ────────────────────────────────────────────────────
    const now = () => performance.now();
    const duration = ms => `${ms.toFixed(2)} ms`;

    function stageTimes(analysis, lex, render, total) {
        // A closed-drawer compile has no per-token clock reads. Never
        // recompile the cached draft just to fill in a missing measurement.
        const stages = lex === undefined
            ? `Lex + parse ${duration(analysis)}`
            : `Lex ${duration(lex)} · Parse ${duration(Math.max(0, analysis - lex))}`;
        const hint = lex === undefined ? ' · Edit to split lex and parse' : '';
        return `${stages} · Render ${duration(render)} · Total ${duration(total)}${hint}`;
    }

    // Keep the original Markdown proof on its single-analysis path so the
    // drawer and diagnostics can reuse the AST. Other routes use convert.
    function updateConversion(input) {
        const start = now();
        const route = { from, to };
        if (to === 'html') route.bodyOnly = true;
        let result = '';
        try {
            result = Keystroke.convert(input, route);
            setText(stats, 'Converted in ' + duration(now() - start));
        } catch (err) {
            conversionError.textContent = 'Conversion failed: ' + String(err);
            conversionError.hidden = false;
            setText(stats, 'Conversion failed');
        }
        downloadOutput.disabled = !conversionError.hidden;
        proofHtml = to === 'html' ? result : '';
        sourceOutput.textContent = to === 'html' ? '' : result;
        writeProof();
    }

    function update() {
        const md = editor.value;
        renderHighlight();
        if (unsavedEdit && editingDraft) saveDraft();
        unsavedEdit = saveFailed;
        renderSaveState();
        $('download-error').hidden = $('ast-error').hidden = true;
        downloadAst.disabled = true;
        conversionError.hidden = true;
        conversionError.textContent = '';
        if (!inspectingMarkdown()) {
            updateConversion(md);
            return;
        }
        const detailed = isOpen('hood');
        let parsed;
        const t0 = now();
        let html;
        let failed = false;
        // The preview, warnings and drawer share one analysis.
        lastParse = { md, ast: null, diagnostics: [], error: null };
        try {
            try {
                const result = detailed ? Keystroke.profileAnalysis(md, now) : Keystroke.analyze(md);
                lastParse = { md, ...result, error: null };
            } catch (err) {
                lastParse.error = err;
                throw err;
            }
            parsed = now();
            html = Keystroke.render(lastParse.ast);
        } catch (err) {
            failed = true;
            html = `<p class="compile-error">Compile error: ${escapeHtml(String(err))}</p>`;
        }
        const finished = now();
        const ms = finished - t0;
        downloadOutput.disabled = failed;
        downloadAst.disabled = !lastParse.ast;
        proofHtml = html;

        showDiagnostics(lastParse.diagnostics);
        writeProof();
        const words = (md.match(/[\p{L}\p{N}’']+/gu) || []).length;
        const detail = failed ? 'compile error'
            : `${words ? `${Math.max(1, Math.round(words / 230))} min read · ` : ''}compiled in ${ms.toFixed(2)} ms`;
        stats.innerHTML = `${words} word${words === 1 ? '' : 's'}<span class="extra"> · ${detail}</span>`;
        $('hood-ms').textContent = failed ? 'compile error'
            : stageTimes(parsed - t0, lastParse.lexerMs, finished - parsed, ms);
        if (body.classList.contains('hood-open')) renderHood(md, html);
    }

    const files = {
        html: ['keystroke.html', 'text/html'],
        latex: ['keystroke.tex', 'application/x-tex'],
        markdown: ['keystroke.md', 'text/markdown'],
        ast: ['keystroke.ast.json', 'application/json'],
    };

    function download(tree) {
        // A click can arrive before the editor's scheduled animation frame.
        if (unsavedEdit) {
            cancelAnimationFrame(pending);
            update();
        }
        if (tree ? downloadAst.disabled : downloadOutput.disabled) return;
        const error = $(tree ? 'ast-error' : 'download-error');
        error.hidden = true;
        try {
            const [filename, type] = files[tree ? 'ast' : to];
            let text = tree ? JSON.stringify(lastParse.ast, null, 2)
                : to === 'html' ? proofHtml : sourceOutput.textContent;
            // Local HTML fragments have no HTTP charset header.
            if (!tree && to === 'html' && text) text = '\uFEFF' + text;
            const blob = new Blob([text], { type: type + ';charset=utf-8' });
            const link = document.createElement('a');
            link.download = filename;
            const url = URL.createObjectURL(blob);
            try {
                link.href = url;
                link.click();
            } finally {
                // Give the browser time to start reading the local file.
                setTimeout(() => URL.revokeObjectURL(url), 30000);
            }
        } catch (err) {
            error.textContent = 'Download failed: ' + String(err);
            error.hidden = false;
        }
    }

    downloadOutput.addEventListener('click', () => download(false));
    downloadAst.addEventListener('click', () => download(true));

    // ── Draft ──────────────────────────────────────────────────────
    // The draft is saved only when the user edits it. A loaded sample is
    // scratch space: editing it must not replace the saved draft, and the
    // "Your draft" option in the sample menu brings the draft back.
    const DRAFT_KEY = 'keystroke:md';
    let editingDraft = true;
    let unsavedEdit = false;
    let draftSaved = false;  // a draft exists in storage
    let saveFailed = false;  // the last save threw, so storage is behind the editor
    let draftOption = null;
    let sourceLabel = 'your draft';

    function loadDraft() {
        try { return localStorage.getItem(DRAFT_KEY); } catch (_) { return null; }
    }

    // Safari ignores `hidden` on <option>, so add the element only once a draft exists.
    function showDraftOption() {
        if (draftOption) return;
        draftOption = new Option('Your draft', 'draft');
        sample.add(draftOption, 1);
    }

    function saveDraft() {
        // Writes throw when storage is full or blocked; the older draft stays in storage.
        try { localStorage.setItem(DRAFT_KEY, editor.value); } catch (_) { saveFailed = true; return; }
        saveFailed = false;
        draftSaved = true;
        showDraftOption();
    }

    function renderSaveState() {
        setText(sourceName, sourceLabel);
        const saved = editingDraft && draftSaved && !saveFailed;
        saveState.classList.toggle('saved', saved);
        saveState.classList.toggle('unsaved', !editingDraft);
        // Only touch the live region when the message changes, so it isn't re-announced per keystroke.
        setText(saveState, sharedExample ? 'Shared example · edits aren’t saved'
            : !editingDraft ? 'Sample · edits aren’t saved'
            : saveFailed ? 'Couldn’t save draft'
            : saved ? 'Draft saved' : 'Edits save in this browser');
    }

    let pending;
    editor.addEventListener('input', () => {
        markRow(null);
        unsavedEdit = true;
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(update);
    });

    // Tab inserts spaces, but focus must never be trapped (WCAG 2.1.2):
    // Shift+Tab always moves focus back, and Esc releases the editor so the
    // next Tab moves focus forward (the same escape hatch CodeMirror uses).
    let tabReleased = false;
    editor.addEventListener('keydown', e => {
        if (e.isComposing) return;
        if (e.key === 'Escape') {
            tabReleased = true;
            return;
        }
        if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !tabReleased) {
            e.preventDefault();
            insertText('    ');
            return;
        }
        tabReleased = false;
    });
    editor.addEventListener('blur', () => { tabReleased = false; });

    sample.addEventListener('change', () => {
        if (sharedExample) return;
        if (unsavedEdit) { cancelAnimationFrame(pending); update(); }
        const isDraft = sample.value === 'draft';
        const text = isDraft ? loadDraft() : SAMPLES[sample.value];
        if (typeof text === 'string') {
            // With no saved draft there is nothing to protect, so edits to
            // the sample become the draft.
            editingDraft = isDraft || loadDraft() === null;
            // A sample that becomes the draft has nothing in storage yet.
            if (editingDraft) draftSaved = isDraft;
            sourceLabel = editingDraft ? 'your draft' : SAMPLE_NAMES[sample.value];
            // The loaded text replaces any edit that couldn't be saved.
            unsavedEdit = false;
            saveFailed = false;
            editor.value = text;
            editor.scrollTop = 0;
            update();
        }
        sample.value = '';
    });

    // ── Layout: manuscript / side by side / proof ─────────────────
    const narrow = matchMedia('(max-width: 860px)');
    let chosenMode = 'both';

    function applyMode() {
        // Side by side doesn't fit a phone; show the manuscript there instead.
        const mode = chosenMode === 'both' && narrow.matches ? 'write' : chosenMode;
        body.dataset.mode = mode;
        modeButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
        manuscript.inert = mode === 'proof';
        proof.inert = mode === 'write';
    }
    modeButtons.forEach(b => b.addEventListener('click', () => { chosenMode = b.dataset.mode; applyMode(); }));
    narrow.addEventListener('change', applyMode);

    // ── Theme ──────────────────────────────────────────────────────
    // Follow the system until the reader picks a theme, then remember the pick.
    // The inline script in <head> applies a saved pick before first paint.
    const THEME_KEY = 'keystroke:theme';
    const prefersDark = matchMedia('(prefers-color-scheme: dark)');
    let themePick = root.dataset.theme || null;

    function applyTheme() {
        if (themePick) root.dataset.theme = themePick; else delete root.dataset.theme;
        const dark = themePick ? themePick === 'dark' : prefersDark.matches;
        root.dataset.resolved = dark ? 'dark' : 'light';
        themeButton.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
        syncProofVars();
    }
    themeButton.addEventListener('click', () => {
        themePick = root.dataset.resolved === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem(THEME_KEY, themePick); } catch (_) { /* keep it for this visit */ }
        applyTheme();
    });
    prefersDark.addEventListener('change', applyTheme);

    // ── Drawer and syntax menu ────────────────────────────────────
    function isOpen(name) {
        return body.classList.contains(`${name}-open`);
    }

    function setOpen(name, open) {
        const panel = name === 'hood' ? hood : cheat;
        const toggle = name === 'hood' ? hoodToggle : cheatToggle;
        const wasOpen = isOpen(name);
        body.classList.toggle(`${name}-open`, open);
        toggle.setAttribute('aria-expanded', String(open));
        panel.inert = !open;
        // Return focus to the toggle when a panel holding focus closes.
        if (wasOpen && !open && panel.contains(document.activeElement)) toggle.focus();
    }
    setOpen('hood', false);
    setOpen('cheat', false);

    function toggleHood() {
        if (!inspectingMarkdown()) return;
        setOpen('cheat', false);
        setOpen('hood', !isOpen('hood'));
        if (isOpen('hood')) renderHood(editor.value, proofHtml);
    }
    hoodToggle.addEventListener('click', toggleHood);
    $('hood-close').addEventListener('click', () => setOpen('hood', false));

    cheatToggle.addEventListener('click', () => {
        setOpen('hood', false);
        const open = !isOpen('cheat');
        setOpen('cheat', open);
        if (open) cheat.querySelector('button').focus();
    });

    // Each item wraps the selection (or a placeholder) in its syntax, then selects
    // the wrapped text so typing replaces it.
    cheat.addEventListener('click', e => {
        const item = e.target.closest('button[data-before]');
        if (!item) return;
        setOpen('cheat', false);
        if (body.dataset.mode === 'proof') { chosenMode = narrow.matches ? 'write' : 'both'; applyMode(); }
        const { before, after = '', placeholder = '' } = item.dataset;
        const start = editor.selectionStart;
        const inner = editor.value.slice(start, editor.selectionEnd) || placeholder;
        insertText(before + inner + after);
        editor.setSelectionRange(start + before.length, start + before.length + inner.length);
    });
    // Safari and Firefox on macOS don't focus a button on click, so pressing an item
    // would blur the focused one with no relatedTarget and close the menu before the
    // click lands. Keeping focus where it is on mousedown stops that.
    cheat.addEventListener('mousedown', e => e.preventDefault());
    cheat.addEventListener('focusout', e => {
        if (isOpen('cheat') && !cheat.contains(e.relatedTarget) && e.relatedTarget !== cheatToggle) setOpen('cheat', false);
    });
    cheat.addEventListener('keydown', e => {
        const items = [...cheat.querySelectorAll('button')];
        const i = items.indexOf(document.activeElement);
        const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        items[(next + items.length) % items.length].focus();
    });

    // Shared by this page and the proof frame (key events in the frame don't reach this document).
    function handleShortcut(e) {
        if (e.key === 'Escape') {
            if (isOpen('cheat')) setOpen('cheat', false);
            else if (isOpen('hood') && document.activeElement !== editor) setOpen('hood', false);
        }
        if (inspectingMarkdown() && (e.metaKey || e.ctrlKey) && e.key === '.') {
            e.preventDefault();
            toggleHood();
        }
    }
    document.addEventListener('keydown', handleShortcut);
    document.addEventListener('click', e => {
        if (isOpen('cheat') && !cheat.contains(e.target) && !cheatToggle.contains(e.target)) setOpen('cheat', false);
    });

    // Changing the input to the current output reverses the route. Never
    // replace the editor value or its pending save when changing formats.
    const markdownPlaceholder = editor.placeholder;
    function syncFormats() {
        setText(downloadOutput, 'Download ' + formats[to]);
        inputFormat.value = from;
        outputFormat.value = to;
        for (const option of outputFormat.options) option.disabled = option.value === from;
        editor.setAttribute('aria-label', formats[from] + ' input');
        editor.placeholder = from === 'markdown' ? markdownPlaceholder : 'Enter ' + formats[from];
        sample.hidden = sharedExample || from !== 'markdown';
        cheatToggle.hidden = from !== 'markdown';
        hoodToggle.hidden = !inspectingMarkdown();
        if (hoodToggle.hidden) {
            setOpen('hood', false);
            showDiagnostics([]);
        }
        if (cheatToggle.hidden) setOpen('cheat', false);
        preview.hidden = to !== 'html';
        sourceOutput.hidden = !preview.hidden;
        sourceOutput.textContent = '';
        setText(pageCount, '');
        setText($('proof-label'), preview.hidden ? formats[to] + ' source' : 'Proof');
    }

    function changeFormat() {
        const next = inputFormat.value;
        if (next === to) to = from;
        else if (outputFormat.value !== next) to = outputFormat.value;
        from = next;
        cancelAnimationFrame(pending);
        syncFormats();
        update();
    }
    inputFormat.addEventListener('change', changeFormat);
    outputFormat.addEventListener('change', changeFormat);

    // The entire example lives after #. Never change the author's address
    // or write to the clipboard while they type.
    const fragmentLimit = 16384;
    const shareLink = $('share-link');
    const shareStatus = $('share-status');
    const copyLink = $('copy-link');
    let sharedExample = false;
    let previousDraft;

    $('share').addEventListener('click', () => {
        shareLink.value = '';
        shareStatus.textContent = '';
        try {
            if (editor.value.length <= fragmentLimit) {
                const fragment = '#ks=1:' + from + ':' + to + ':' + encodeURIComponent(editor.value);
                if (fragment.length <= fragmentLimit) shareLink.value = location.origin + location.pathname + fragment;
            }
            if (!shareLink.value) shareStatus.textContent = 'Shorten the example to fit the 16,384-character encoded link limit.';
        } catch {
            shareStatus.textContent = 'This source contains invalid Unicode and cannot be shared.';
        }
        shareLink.hidden = copyLink.disabled = !shareLink.value;
        $('share-dialog').showModal();
        if (shareLink.value) shareLink.select();
    });

    copyLink.addEventListener('click', async () => {
        shareLink.select();
        try {
            await navigator.clipboard.writeText(shareLink.value);
            shareStatus.textContent = 'Link copied.';
        } catch {
            shareStatus.textContent = 'Copy the selected link manually.';
        }
    });

    function readExample(hash) {
        if (hash.length > fragmentLimit) return null;
        const match = /^#ks=1:(markdown|html|latex):(markdown|html|latex):(.*)$/.exec(hash);
        if (!match || match[1] === match[2]) return null;
        try {
            return { from: match[1], to: match[2], source: decodeURIComponent(match[3]) };
        } catch {
            return null;
        }
    }

    function openExample(hash) {
        const example = readExample(hash);
        $('share-notice').hidden = false;
        $('leave-example').hidden = !example && !sharedExample;
        if (!example) {
            setText($('share-message'), 'Cannot open this link. The example is invalid, too large or uses an unsupported version.');
            return;
        }
        cancelAnimationFrame(pending);
        if (!sharedExample) {
            if (unsavedEdit) update();
            previousDraft = { text: editor.value, from, to, editingDraft, sourceLabel, saveFailed };
        }
        unsavedEdit = saveFailed = false;
        sharedExample = true;
        editingDraft = false;
        sourceLabel = 'shared example';
        from = example.from;
        to = example.to;
        editor.value = example.source;
        setText($('share-message'), 'Shared example. Remote images are blocked.');
        setText($('leave-example'), draftSaved && previousDraft.editingDraft ? 'Return to draft' : 'Back to playground');
    }

    function restoreDraft() {
        cancelAnimationFrame(pending);
        sharedExample = false;
        ({ from, to, editingDraft, sourceLabel, saveFailed } = previousDraft);
        unsavedEdit = saveFailed;
        editor.value = previousDraft.text;
        previousDraft = null;
        $('share-notice').hidden = true;
    }

    function loadFragment() {
        if (location.hash.startsWith('#ks=')) openExample(location.hash);
        else if (sharedExample) restoreDraft();
        else {
            $('share-notice').hidden = true;
            return;
        }
        initProof(sharedExample);
        syncFormats();
        update();
    }

    window.addEventListener('hashchange', loadFragment);
    $('leave-example').addEventListener('click', () => {
        history.replaceState(history.state, '', location.pathname + location.search);
        loadFragment();
        editor.focus();
    });

    // ── Start ──────────────────────────────────────────────────────
    const saved = loadDraft();
    if (saved !== null) { showDraftOption(); draftSaved = true; }
    editor.value = saved ?? SAMPLES.tour;
    applyTheme();
    applyMode();
    if (location.hash.startsWith('#ks=')) loadFragment();
    else {
        initProof(false);
        syncFormats();
        update();
    }
})();
