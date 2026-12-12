import { readFileSync } from 'fs';
import { join } from 'path';
import * as vm from 'vm';
import * as Keystroke from '../src/web';

// The playground script (public/js/app.js) is plain browser JavaScript. These
// tests run it in a vm context against a hand-written stand-in for the few DOM
// APIs it touches, so its behavior can be checked without a browser.

const APP_JS = join(__dirname, '..', 'public', 'js', 'app.js');
export const DRAFT_KEY = 'keystroke:md';

type Listener = (event: unknown) => void;

const ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };

class FakeClassList {
    private names = new Set<string>();
    add(name: string) { this.names.add(name); }
    remove(name: string) { this.names.delete(name); }
    contains(name: string) { return this.names.has(name); }
    toggle(name: string, force?: boolean) {
        const on = force ?? !this.names.has(name);
        if (on) this.names.add(name); else this.names.delete(name);
        return on;
    }
}

class FakeElement {
    classList = new FakeClassList();
    dataset: Record<string, string> = {};
    value = '';
    srcdoc = '';
    scrollTop = 0;
    selectionStart = 0;
    selectionEnd = 0;
    children: FakeElement[] = [];
    attributes = new Map<string, string>();
    scrollIntoView() {}
    getBoundingClientRect() { return { top: 0 }; }
    setSelectionRange(start: number, end: number) {
        this.selectionStart = start;
        this.selectionEnd = end;
    }
    clientWidth = 0;
    inert = false;
    hidden = false;
    disabled = false;
    contentDocument = null;
    options: unknown[] = [];
    /** How many times textContent was assigned: a live region is announced on each write. */
    textWrites = 0;
    /** How many times innerHTML was assigned. Each write replaces the element's child nodes, as textContent does. */
    htmlWrites = 0;
    private text = '';
    private html = '';
    private listeners = new Map<string, Listener[]>();

    get textContent() { return this.text; }
    set textContent(text: string) {
        this.text = String(text);
        this.html = this.text.replace(/[&<>]/g, c => ESCAPES[c]);
        this.textWrites++;
    }
    get innerHTML() { return this.html; }
    set innerHTML(html: string) {
        this.html = String(html);
        // Tags dropped and entities decoded: close enough to the text a browser would report.
        this.text = this.html.replace(/<[^>]*>/g, '').replace(/&(?:amp|lt|gt|quot|#39);/g, e => ENTITIES[e]);
        this.htmlWrites++;
    }

    addEventListener(type: string, listener: Listener) {
        this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
    }
    dispatch(type: string, event: object = {}) {
        for (const listener of this.listeners.get(type) ?? []) listener({ type, ...event });
    }
    add(option: unknown, index: number) { this.options.splice(index, 0, option); }
    setAttribute(name: string, value: string) { this.attributes.set(name, value); }
    removeAttribute(name: string) { this.attributes.delete(name); }
    focus() {}
    showModal() {}
    select() {}
    contains() { return false; }
    querySelector() { return null; }
    closest() { return null; }
}

/** localStorage that can be made to throw: on writes like a full store, or on everything like a blocked one. */
class FakeStorage {
    failWrites = false;
    blocked = false;
    private items = new Map<string, string>();
    getItem(key: string) {
        if (this.blocked) throw new Error('SecurityError');
        return this.items.get(key) ?? null;
    }
    setItem(key: string, value: string) {
        if (this.blocked) throw new Error('SecurityError');
        if (this.failWrites) throw new Error('QuotaExceededError');
        this.items.set(key, String(value));
    }
}

export function loadPlayground(options: {
    draft?: string;
    hash?: string;
    failWrites?: boolean;
    blocked?: boolean;
    /** Text the parser throws on, standing in for a compiler bug. */
    failParseOf?: string;
    now?: () => number;
} = {}) {
    const storage = new FakeStorage();
    if (options.draft !== undefined) storage.setItem(DRAFT_KEY, options.draft);
    storage.failWrites = options.failWrites ?? false;
    storage.blocked = options.blocked ?? false;

    const elements = new Map<string, FakeElement>();
    const byId = (id: string) => {
        if (!elements.has(id)) elements.set(id, new FakeElement());
        return elements.get(id)!;
    };
    let frame: (() => void) | null = null;
    const media = { matches: false, addEventListener() {} };

    let focused: FakeElement | null = null;
    const listeners = new Map<string, Listener[]>();
    const parser = { failOn: options.failParseOf, analyses: 0 };
    const analyze = (md: string) => {
        parser.analyses++;
        if (md === parser.failOn) throw new Error('parser bug');
        return Keystroke.analyze(md);
    };
    const profileAnalysis = (md: string, now: () => number) => {
        parser.analyses++;
        if (md === parser.failOn) throw new Error('parser bug');
        return Keystroke.profileAnalysis(md, now);
    };
    const parse = (md: string) => {
        if (md === parser.failOn) throw new Error('parser bug');
        return Keystroke.parse(md);
    };

    const convert = (source: string, route: Parameters<typeof Keystroke.convert>[1]) => {
        if (source === parser.failOn) throw new Error('<b>conversion failed</b>');
        return Keystroke.convert(source, route);
    };
    byId('output-format').options = ['markdown', 'html', 'latex'].map(value => ({ value }));
    const downloads: { filename: string; blob: Blob }[] = [];
    const urls = new Map<string, Blob>();
    const location = { origin: 'https://example.org', pathname: '/', search: '', hash: options.hash ?? '' };
    let onHashChange = () => {};
    vm.runInNewContext(readFileSync(APP_JS, 'utf8'), {
        location,
        history: { replaceState() { location.hash = ''; } },
        window: { addEventListener(name: string, callback: () => void) {
            if (name === 'hashchange') onHashChange = callback;
        } },
        Blob,
        URL: {
            createObjectURL(blob: Blob) {
                const url = 'blob:' + urls.size;
                urls.set(url, blob);
                return url;
            },
            revokeObjectURL(url: string) { urls.delete(url); },
        },
        setTimeout(callback: () => void) { callback(); },
        Keystroke: { ...Keystroke, parse, analyze, profileAnalysis, convert },
        localStorage: storage,
        document: {
            documentElement: new FakeElement(),
            body: new FakeElement(),
            get activeElement() { return focused; },
            createElement(tag: string) {
                if (tag !== 'a') throw new Error('Unexpected element ' + tag);
                return {
                    href: '', download: '',
                    click() { downloads.push({ filename: this.download, blob: urls.get(this.href)! }); },
                };
            },
            createTreeWalker: () => ({ nextNode: () => null }),
            getElementById: byId,
            querySelectorAll: () => [],
            addEventListener(type: string, listener: Listener) {
                listeners.set(type, [...(listeners.get(type) ?? []), listener]);
            },
            execCommand: () => false,
        },
        NodeFilter: { SHOW_TEXT: 4 },
        performance: { now: options.now ?? (() => 0) },
        requestAnimationFrame: (callback: () => void) => { frame = callback; return 1; },
        cancelAnimationFrame: () => { frame = null; },
        matchMedia: () => media,
        getComputedStyle: () => ({ colorScheme: 'light', getPropertyValue: () => '' }),
        ResizeObserver: class { observe() {} },
        Option: class { constructor(public text: string, public value: string) {} },
    }, { filename: APP_JS });

    const editor = byId('editor');
    const sample = byId('sample');
    return {
        editor,
        storage,
        navigate(hash: string) { location.hash = hash; onHashChange(); },
        downloads,
        urls,
        changeFormat(side: 'input' | 'output', value: string) {
            const select = byId(side + '-format');
            select.value = value;
            select.dispatch('change');
        },
        keydown(event: object) {
            for (const listener of listeners.get('keydown') ?? []) listener(event);
        },
        moveCaret(offset: number) {
            focused = editor;
            editor.setSelectionRange(offset, offset);
            editor.dispatch('selectionchange');
        },
        /** Set `failOn` to change which text the parser throws on; undefined stops it failing. */
        parser,
        saveState: byId('save-state'),
        /** Any element of the page, by id. */
        el: byId,
        /** The "Under the hood" drawer's three panes. */
        tokens: byId('tokens-out'),
        ast: byId('ast-out'),
        html: byId('html-out'),
        /** Press the "Under the hood" pill: opens the drawer, or closes it when open. */
        toggleHood() { byId('hood-toggle').dispatch('click'); },
        closeHood() { byId('hood-close').dispatch('click'); },
        /** Press "Show N more" or "Show all N" under a long token stream. */
        showTokens(which: 'more' | 'all') {
            const button = { dataset: { tokens: which } };
            byId('tokens-out').dispatch('click', { target: { closest: () => button } });
        },
        /** Type into the editor and let the pending animation frame recompile. */
        type(text: string) {
            this.typeWithoutFrame(text);
            this.runFrame();
        },
        /** Run the pending animation frame, if any. */
        runFrame() {
            const run = frame;
            frame = null;
            run?.();
        },
        /** Type into the editor, leaving the recompile waiting for its animation frame. */
        typeWithoutFrame(text: string) {
            editor.value = text;
            editor.dispatch('input');
        },
        hasPendingFrame: () => frame !== null,
        /** Pick an entry from the sample menu ('draft' is "Your draft"). */
        pick(name: string) {
            sample.value = name;
            sample.dispatch('change');
        },
    };
}
