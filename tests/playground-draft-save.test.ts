import { readFileSync } from 'fs';
import { join } from 'path';
import * as vm from 'vm';
import * as Keystroke from '../src/web';

// The playground script (public/js/app.js) is plain browser JavaScript. These
// tests run it in a vm context against a hand-written stand-in for the few DOM
// APIs it touches, so the draft status can be checked without a browser.

const APP_JS = join(__dirname, '..', 'public', 'js', 'app.js');
const DRAFT_KEY = 'keystroke:md';

const SAVED = 'Draft saved';
const SAVE_FAILED = 'Couldn’t save draft';
const NOT_SAVED_YET = 'Edits save in this browser';
const SAMPLE = 'Sample · edits aren’t saved';

type Listener = (event: unknown) => void;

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
    innerHTML = '';
    srcdoc = '';
    scrollTop = 0;
    clientWidth = 0;
    inert = false;
    contentDocument = null;
    options: unknown[] = [];
    /** How many times textContent was assigned: a live region is announced on each write. */
    textWrites = 0;
    private text = '';
    private listeners = new Map<string, Listener[]>();

    get textContent() { return this.text; }
    set textContent(text: string) { this.text = String(text); this.textWrites++; }

    addEventListener(type: string, listener: Listener) {
        this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
    }
    dispatch(type: string) {
        for (const listener of this.listeners.get(type) ?? []) listener({ type });
    }
    add(option: unknown, index: number) { this.options.splice(index, 0, option); }
    setAttribute() {}
    focus() {}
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

function loadPlayground(options: { draft?: string; failWrites?: boolean; blocked?: boolean } = {}) {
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

    vm.runInNewContext(readFileSync(APP_JS, 'utf8'), {
        Keystroke,
        localStorage: storage,
        document: {
            documentElement: new FakeElement(),
            body: new FakeElement(),
            activeElement: null,
            getElementById: byId,
            querySelectorAll: () => [],
            addEventListener() {},
            execCommand: () => false,
        },
        performance: { now: () => 0 },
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
        saveState: byId('save-state'),
        /** Type into the editor and let the pending animation frame recompile. */
        type(text: string) {
            this.typeWithoutFrame(text);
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

describe('playground draft status', () => {
    test('says the draft is saved after an edit is stored', () => {
        const page = loadPlayground();
        expect(page.saveState.textContent).toBe(NOT_SAVED_YET);

        page.type('first');

        expect(page.storage.getItem(DRAFT_KEY)).toBe('first');
        expect(page.saveState.textContent).toBe(SAVED);
        expect(page.saveState.classList.contains('saved')).toBe(true);
    });

    test('does not say "Draft saved" when a later save fails (#125)', () => {
        const page = loadPlayground();
        page.type('first');
        page.storage.failWrites = true;

        page.type('first, then more');

        // Storage still holds the older text, so the status must not claim otherwise.
        expect(page.storage.getItem(DRAFT_KEY)).toBe('first');
        expect(page.saveState.textContent).toBe(SAVE_FAILED);
        expect(page.saveState.classList.contains('saved')).toBe(false);
    });

    test('goes back to "Draft saved" once a later edit saves (#125)', () => {
        const page = loadPlayground();
        page.type('first');
        page.storage.failWrites = true;
        page.type('first, then more');
        page.storage.failWrites = false;

        page.type('first, then more, and more');

        expect(page.storage.getItem(DRAFT_KEY)).toBe('first, then more, and more');
        expect(page.saveState.textContent).toBe(SAVED);
        expect(page.saveState.classList.contains('saved')).toBe(true);
    });

    test('reports a failure when the very first save fails', () => {
        const page = loadPlayground({ failWrites: true });

        page.type('never stored');

        expect(page.storage.getItem(DRAFT_KEY)).toBeNull();
        expect(page.saveState.textContent).toBe(SAVE_FAILED);
    });

    test('reports a failure when storage is blocked for reads and writes', () => {
        const page = loadPlayground({ blocked: true });
        expect(page.saveState.textContent).toBe(NOT_SAVED_YET);

        page.type('never stored');

        expect(page.saveState.textContent).toBe(SAVE_FAILED);
    });

    test('reports a failure for a draft restored from an earlier visit', () => {
        const page = loadPlayground({ draft: 'from last time', failWrites: true });
        expect(page.saveState.textContent).toBe(SAVED);

        page.type('from last time, edited');

        expect(page.storage.getItem(DRAFT_KEY)).toBe('from last time');
        expect(page.saveState.textContent).toBe(SAVE_FAILED);
    });

    test('announces the failure once, not on every keystroke', () => {
        const page = loadPlayground();
        page.type('first');
        page.storage.failWrites = true;
        page.type('first a');
        const writes = page.saveState.textWrites;

        page.type('first ab');
        page.type('first abc');

        expect(page.saveState.textContent).toBe(SAVE_FAILED);
        expect(page.saveState.textWrites).toBe(writes);
    });

    test('tries the failed save again before a sample replaces the text', () => {
        const page = loadPlayground();
        page.type('first');
        page.storage.failWrites = true;
        page.type('first, then more');
        page.storage.failWrites = false;

        page.pick('math');

        expect(page.storage.getItem(DRAFT_KEY)).toBe('first, then more');
        expect(page.saveState.textContent).toBe(SAMPLE);
    });

    test('saves an edit still waiting for its frame before a sample replaces the text', () => {
        const page = loadPlayground();
        page.type('first');
        page.storage.failWrites = true;
        page.type('first, then more');
        page.storage.failWrites = false;
        page.typeWithoutFrame('first, then more, and more');

        page.pick('math');

        expect(page.hasPendingFrame()).toBe(false);
        expect(page.storage.getItem(DRAFT_KEY)).toBe('first, then more, and more');
        expect(page.saveState.textContent).toBe(SAMPLE);
    });

    test('drops the failure once the stored draft is loaded again', () => {
        const page = loadPlayground();
        page.type('first');
        page.storage.failWrites = true;
        page.type('first, then more');

        page.pick('math');
        expect(page.saveState.textContent).toBe(SAMPLE);
        page.pick('draft');

        // The editor now shows exactly what storage holds.
        expect(page.editor.value).toBe('first');
        expect(page.saveState.textContent).toBe(SAVED);
        expect(page.saveState.classList.contains('saved')).toBe(true);
    });

    test('a sample opened after a failed first save starts without the failure', () => {
        const page = loadPlayground({ failWrites: true });
        page.type('never stored');

        // No draft exists, so the sample becomes the draft and nothing has failed for it yet.
        page.pick('lists');

        expect(page.saveState.textContent).toBe(NOT_SAVED_YET);
        page.type('lists, edited');
        expect(page.saveState.textContent).toBe(SAVE_FAILED);
    });

    test('does not call a sample "Draft saved" when storage stops answering after a save', () => {
        const page = loadPlayground();
        page.type('first');
        page.storage.blocked = true;
        page.type('first, then more');
        expect(page.saveState.textContent).toBe(SAVE_FAILED);

        // The stored draft can't be read, so the sample becomes the draft. Nothing of it is saved.
        page.pick('math');

        expect(page.saveState.textContent).toBe(NOT_SAVED_YET);
        expect(page.saveState.classList.contains('saved')).toBe(false);

        // Once storage answers again, the stored draft still loads as saved.
        page.storage.blocked = false;
        page.pick('draft');
        expect(page.editor.value).toBe('first');
        expect(page.saveState.textContent).toBe(SAVED);
    });

    // A failed save stays pending and is tried again later. These two check that the
    // retry can only ever write the user's own unsaved draft edit, never a sample.
    test('never saves an unedited sample after a failed first save', () => {
        const page = loadPlayground({ failWrites: true });
        page.type('never stored');
        page.pick('lists');
        page.storage.failWrites = false;

        page.pick('math');

        expect(page.storage.getItem(DRAFT_KEY)).toBeNull();
        expect(page.saveState.textContent).toBe(NOT_SAVED_YET);
    });

    test('never overwrites the stored draft with sample edits after a failed save', () => {
        const page = loadPlayground();
        page.type('first');
        page.storage.failWrites = true;
        page.type('first, then more');
        page.pick('math');
        page.storage.failWrites = false;

        page.type('scratch edit to the math sample');
        page.pick('lists');

        expect(page.storage.getItem(DRAFT_KEY)).toBe('first');
        expect(page.saveState.textContent).toBe(SAMPLE);
    });
});
