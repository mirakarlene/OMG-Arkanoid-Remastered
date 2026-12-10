import test from 'node:test';
import assert from 'node:assert/strict';
import { LevelEditorModel } from '../editorModel.js';
import { blockData, createLevelBricks, parseLevelJSON } from '../levelData.js';

const canvas = { width: 900, height: 600 };

test('editor exports imported block properties in the same format the game reads', () => {
    const editor = new LevelEditorModel(canvas);
    const blocks = [
        { x: 82, y: 58, width: 64, height: 18, type: 'multiHit', hits: 9, color: '#c76443', shape: 'diamond' },
        { x: 190, y: 120, width: 40, height: 20, type: 'chrono', hits: 4, color: '#aad5fa', shape: 'semicircle' },
    ];
    editor.replace(blocks);
    const exported = parseLevelJSON(editor.json());
    assert.deepEqual(createLevelBricks(exported, canvas).map(blockData), blocks);
});

test('failed import leaves the existing level and selection intact', () => {
    const editor = new LevelEditorModel(canvas);
    const block = editor.place({ x: 100, y: 100 }, { type: 'normal' });
    const outside = { ...blockData(block), x: 890, type: 'chrono' };

    assert.throws(() => editor.replace([blockData(block), outside]), /Хроноблок №2/);
    assert.deepEqual(editor.blocks, [block]);
    assert.deepEqual([...editor.selection], [block]);

    editor.replace([]);
    assert.deepEqual(editor.blocks, []);
    assert.equal(editor.selection.size, 0);
});

test('marquee extends a selection and group movement preserves spacing at the edge', () => {
    const editor = new LevelEditorModel(canvas);
    const first = editor.place({ x: 100, y: 80 }, { type: 'normal' });
    const second = editor.place({ x: 200, y: 160 }, { type: 'normal' });
    editor.place({ x: 400, y: 40 }, { type: 'normal' });

    editor.selectArea({ left: 178, top: 118, right: 224, bottom: 181 }, [first]);
    assert.deepEqual([...editor.selection], [first, second]);

    editor.move(editor.positions(), 900, -600);
    assert.deepEqual(editor.snapshot().map(({ x, y }) => [x, y]), [[760, 0], [860, 80]]);
});

test('clipboard snapshots retain group properties and paste within the field', () => {
    const editor = new LevelEditorModel(canvas);
    const first = editor.place({ x: 900, y: 480 }, { type: 'chrono', color: '#dd7711', shape: 'circle', hits: 5 });
    const second = editor.place({ x: 800, y: 600 }, { type: 'bonus', color: '#226644', shape: 'diamond', hits: 2 });
    editor.select([first, second]);

    const copied = editor.snapshot();
    editor.remove();
    assert.equal(editor.blocks.length, 0);
    editor.paste(copied);

    assert.deepEqual(editor.snapshot(), copied.map(block => ({ ...block, x: block.x - 20, y: block.y - 20 })));
    assert.notEqual(editor.blocks[0], first);
});

test('editing selected blocks changes only the requested properties and clamps a semicircle', () => {
    const editor = new LevelEditorModel(canvas);
    const first = editor.place({ x: 100, y: 0 }, { type: 'normal' });
    const second = editor.place({ x: 220, y: 0 }, { type: 'normal' });
    const other = editor.place({ x: 340, y: 0 }, { type: 'normal' });
    editor.select([first, second]);

    editor.update({ type: 'chrono', shape: 'semicircle', color: '#ff8800', hits: 6 });

    assert.deepEqual(editor.snapshot().map(({ y, type, shape, color, hits }) => [y, type, shape, color, hits]), [
        [20, 'chrono', 'semicircle', '#ff8800', 6],
        [20, 'chrono', 'semicircle', '#ff8800', 6],
    ]);
    assert.equal(editor.blocks[2], other);
    assert.equal(other.hits, 1);
});
