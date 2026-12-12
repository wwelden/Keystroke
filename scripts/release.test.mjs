import assert from 'node:assert/strict';
import test from 'node:test';
import { plan } from './release.mjs';

test('release priority and notes', () => {
    const fixes = ['fix(cli): pipe input', 'docs: usage'];
    const features = [...fixes, 'feat: parse tables'];
    assert.equal(plan('1.2.3', fixes).version, '1.2.4');
    const release = plan('1.2.3', features);
    assert.equal(release.version, '1.3.0');
    assert.match(release.notes, /### Features\n\n- feat: parse tables/);
    assert.match(release.notes, /### Fixes\n\n- fix\(cli\): pipe input/);
    for (const breaking of ['feat(api)!: remove alias', 'fix: output\n\nBREAKING CHANGE: new default']) {
        assert.equal(plan('1.2.3', [...features, breaking]).version, '2.0.0');
    }
    assert.throws(() => plan('1.2.3', []), /No changes/);
});
