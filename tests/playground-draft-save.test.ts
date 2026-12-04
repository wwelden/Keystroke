import { DRAFT_KEY, loadPlayground } from './playground';

const SAVED = 'Draft saved';
const SAVE_FAILED = 'Couldn’t save draft';
const NOT_SAVED_YET = 'Edits save in this browser';
const SAMPLE = 'Sample · edits aren’t saved';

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
