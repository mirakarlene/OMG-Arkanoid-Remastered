import { BLOCK_SHAPES, BLOCK_TYPES, blockDefaults } from './blockCatalog.js';
import { gridSize, LevelEditorModel, snapToGrid } from './editorModel.js';
import { parseLevelJSON } from './levelData.js';
import { Renderer } from './renderer.js';

const byId = id => document.getElementById(id);
const canvas = byId('editorGrid');
const ctx = canvas.getContext('2d');
const renderer = new Renderer({ canvas, ctx });
const model = new LevelEditorModel(canvas);
const fields = {
    type: byId('editorType'),
    shape: byId('editorShape'),
    hits: byId('editorHits'),
    color: byId('editorColor'),
};
const actions = {
    copy: byId('editorCopy'),
    paste: byId('editorPaste'),
    duplicate: byId('editorDuplicate'),
    cut: byId('editorCut'),
    delete: byId('editorDelete'),
};
const transfer = byId('editorTransfer');
const jsonField = byId('editorJSON');
const fileInput = byId('editorFile');
let transferMode;
let transferVersion = 0;
let clipboardText = '';
let localCopyOnly = false;
let tool = 'place';
let gesture;
const template = { type: 'normal', shape: 'rect', color: blockDefaults('normal').color, hits: 1 };

for (const [type, { label }] of Object.entries(BLOCK_TYPES)) {
    fields.type.add(new Option(label, type));
}
for (const [shape, label] of Object.entries(BLOCK_SHAPES)) {
    fields.shape.add(new Option(label, shape));
}

function announce(text = '') {
    byId('editorStatus').textContent = text;
}

function colorValue(color) {
    ctx.save();
    ctx.fillStyle = '#06d6a0';
    ctx.fillStyle = color;
    const value = ctx.fillStyle;
    ctx.restore();
    if (value.startsWith('#')) return value;
    const rgb = value.match(/^rgba?\((\d+), (\d+), (\d+)/);
    return rgb ? '#' + rgb.slice(1).map(part => Number(part).toString(16).padStart(2, '0')).join('') : '#06d6a0';
}

function setSelect(select, value) {
    select.querySelector('option[data-current]')?.remove();
    if (![...select.options].some(option => option.value === value)) {
        const option = new Option(value || 'Разные', value);
        option.dataset.current = '';
        option.disabled = !value;
        select.prepend(option);
    }
    select.value = value;
}

function renderInspector() {
    const selection = [...model.selection];
    const count = selection.length;
    const sameValue = field => (
        count ? selection.every(brick => brick[field] === selection[0][field]) ? selection[0][field] : '' : template[field]
    );
    byId('editorCount').textContent = 'Блоков ' + model.blocks.length + ' · Выбрано ' + count;
    byId('editorScope').textContent = count ? 'Выбранные блоки' : 'Новый блок';
    setSelect(fields.type, sameValue('type'));
    setSelect(fields.shape, sameValue('shape'));
    fields.hits.value = sameValue('hits');
    fields.hits.placeholder = count > 1 ? 'Разное' : '';
    const color = sameValue('color');
    fields.color.value = colorValue(color || template.color);
    fields.color.title = color ? '' : 'У выбранных блоков разные цвета';
    fields.color.setAttribute('aria-label', color ? 'Цвет' : 'Разные цвета, задать общий цвет');
    for (const action of [actions.copy, actions.cut, actions.duplicate, actions.delete]) {
        action.disabled = !count;
    }
}

function gridLines(every, color) {
    ctx.beginPath();
    for (let x = every; x < canvas.width; x += every) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, canvas.height);
    }
    for (let y = every; y < canvas.height; y += every) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(canvas.width, y + 0.5);
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = color;
    ctx.stroke();
}

function paint() {
    ctx.fillStyle = '#171a2d';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    gridLines(gridSize, '#272b46');
    gridLines(gridSize * 5, '#434365');
    for (const brick of model.blocks) renderer.drawBlock(ctx, brick);
    ctx.strokeStyle = '#ffe193';
    ctx.lineWidth = 2;
    for (const brick of model.selection) {
        const { left, top, right, bottom } = brick.boundsAt();
        ctx.strokeRect(left, top, right - left, bottom - top);
    }
    if (gesture?.area) {
        const { left, top, right, bottom } = gesture.area;
        ctx.fillStyle = '#ae98fc33';
        ctx.strokeStyle = '#bdabff';
        ctx.fillRect(left, top, right - left, bottom - top);
        ctx.strokeRect(left, top, right - left, bottom - top);
    }
}

function render() {
    renderInspector();
    paint();
    if (transferMode === 'export') jsonField.value = model.json();
}

function useTool(name) {
    tool = name;
    byId('editorPlace').setAttribute('aria-pressed', String(name === 'place'));
    byId('editorSelect').setAttribute('aria-pressed', String(name === 'select'));
    byId('editorHelp').textContent = name === 'place'
        ? 'Клик по пустой клетке размещает блок. Потяните от пустой клетки, чтобы выделить группу.'
        : 'Клик выделяет блок. Протяните рамку для группы. Shift добавляет блоки к выделению.';
    canvas.focus({ preventScroll: true });
}

function updateProperty(name) {
    const field = fields[name];
    const value = name === 'hits' ? field.valueAsNumber : field.value;
    if (name === 'hits' && (!Number.isSafeInteger(value) || value < 1)) {
        announce('Укажите целое число попаданий от 1.');
        renderInspector();
        return;
    }
    if (value === '') return;
    if (model.selection.size) {
        model.update({ [name]: value });
    } else {
        template[name] = value;
        if (name === 'type') {
            const defaults = blockDefaults(value);
            template.hits = defaults.hits;
            template.color = defaults.color;
        }
    }
    announce();
    render();
}

function gridPoint(event) {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    return {
        x: (event.clientX - left) * canvas.width / width,
        y: (event.clientY - top) * canvas.height / height,
    };
}

function beginGesture(event) {
    if (event.button !== 0 || gesture) return;
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    const start = gridPoint(event);
    const brick = model.hit(start);
    const keep = [...model.selection];
    const additive = event.shiftKey || event.ctrlKey || event.metaKey;
    if (brick && !model.selection.has(brick)) model.select(additive ? [...keep, brick] : [brick]);
    gesture = {
        pointerId: event.pointerId, start, brick, keep, additive,
        positions: brick ? model.positions() : [], moved: false,
    };
    announce();
    render();
}

function updateGesture(event) {
    if (gesture?.pointerId !== event.pointerId) return;
    const point = gridPoint(event);
    const { start } = gesture;
    const dx = point.x - start.x;
    const dy = point.y - start.y;
    if (!gesture.moved && Math.hypot(dx, dy) < 6) return;
    gesture.moved = true;
    if (gesture.brick) {
        model.move(gesture.positions, snapToGrid(dx), snapToGrid(dy));
    } else {
        gesture.area = {
            left: Math.min(start.x, point.x), right: Math.max(start.x, point.x),
            top: Math.min(start.y, point.y), bottom: Math.max(start.y, point.y),
        };
        model.selectArea(gesture.area, gesture.additive ? gesture.keep : []);
        renderInspector();
    }
    paint();
}

function finishGesture(event) {
    if (gesture?.pointerId !== event.pointerId) return;
    updateGesture(event);
    const { moved, brick, keep, additive, start } = gesture;
    gesture = undefined;
    if (!moved) {
        if (brick) {
            if (additive && keep.includes(brick)) model.selection.delete(brick);
            else if (!additive) model.select([brick]);
        } else if (!additive && tool === 'place') {
            model.place(start, template);
        } else if (!additive) {
            model.select([]);
        }
    }
    render();
}

function cancelGesture() {
    if (!gesture) return;
    for (const { brick, x, y } of gesture.positions) {
        brick.x = x;
        brick.y = y;
    }
    model.select(gesture.keep);
    gesture = undefined;
    render();
}

function editable(target) {
    return target?.closest?.('input, textarea, select, [contenteditable]');
}

function copiedBlocks() {
    const blocks = model.snapshot();
    return blocks.length ? JSON.stringify(blocks, null, 2) : '';
}

function pasteBlocks(text) {
    try {
        model.paste(parseLevelJSON(text));
        announce('Вставлено блоков ' + model.selection.size);
        render();
        canvas.focus({ preventScroll: true });
    } catch (error) {
        announce(error.message);
    }
}

function nativeCopy(event) {
    if (editable(event.target) || !event.clipboardData || gesture) return;
    const text = copiedBlocks();
    if (!text) return;
    event.preventDefault();
    event.clipboardData.setData('text/plain', text);
    clipboardText = text;
    localCopyOnly = false;
    if (event.type === 'cut') model.remove();
    announce(event.type === 'cut' ? 'Выбранные блоки вырезаны.' : 'Выбранные блоки скопированы.');
    render();
}

async function copyBlocks(cut) {
    const text = copiedBlocks();
    if (!text) return;
    clipboardText = text;
    localCopyOnly = true;
    if (cut) {
        model.remove();
        render();
    }
    let systemClipboard = false;
    try {
        await navigator.clipboard.writeText(text);
        systemClipboard = true;
        if (clipboardText === text) localCopyOnly = false;
    } catch {
        // The editor keeps a copy for toolbar paste without clipboard permission.
    }
    const destination = systemClipboard ? 'в буфер обмена' : 'в буфер редактора';
    announce(cut ? 'Блоки вырезаны ' + destination + '.' : 'Блоки скопированы ' + destination + '.');
}

async function pasteFromToolbar() {
    if (localCopyOnly) return pasteBlocks(clipboardText);
    let text;
    try {
        text = await navigator.clipboard.readText();
    } catch {
        text = clipboardText;
    }
    if (!text?.trim()) text = clipboardText;
    if (text) pasteBlocks(text);
    else announce('Скопируйте блоки или вставьте JSON через «Импорт».');
}

function duplicate() {
    if (model.selection.size) pasteBlocks(copiedBlocks());
}

function removeSelected() {
    if (!model.selection.size) return;
    model.remove();
    announce('Выбранные блоки удалены.');
    render();
}

function showTransfer(mode) {
    if (mode && mode === transferMode) {
        jsonField.focus({ preventScroll: true });
        return;
    }
    transferMode = mode;
    transferVersion++;
    const importing = mode === 'import';
    const exporting = mode === 'export';
    transfer.hidden = !mode;
    byId('editorImport').setAttribute('aria-expanded', String(importing));
    byId('editorExport').setAttribute('aria-expanded', String(exporting));
    jsonField.readOnly = exporting;
    for (const id of ['editorTransferRead', 'editorTransferOpen', 'editorTransferApply']) {
        byId(id).hidden = !importing;
    }
    for (const id of ['editorTransferCopy', 'editorTransferSave']) {
        byId(id).hidden = !exporting;
    }
    if (!mode) return;
    if (exporting) jsonField.value = model.json();
    if (importing) {
        jsonField.value = '';
        byId('editorTransferApply').textContent = model.blocks.length ? 'Заменить уровень' : 'Загрузить';
    }
    announce();
    jsonField.focus({ preventScroll: true });
}

function loadTransfer() {
    if (transferMode !== 'import') return;
    try {
        model.replace(parseLevelJSON(jsonField.value));
        showTransfer();
        announce('Уровень загружен.');
        render();
        canvas.focus({ preventScroll: true });
    } catch (error) {
        announce(error.message);
        jsonField.focus({ preventScroll: true });
    }
}

async function readTransferClipboard() {
    const version = transferVersion;
    try {
        const text = await navigator.clipboard.readText();
        if (version !== transferVersion) return;
        if (!text.trim()) return announce('Буфер обмена пуст.');
        jsonField.value = text;
        jsonField.focus({ preventScroll: true });
        announce();
    } catch {
        if (version === transferVersion) announce('Вставьте JSON в поле через Ctrl+V.');
    }
}

async function openTransferFile() {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const version = transferVersion;
    try {
        const json = await file.text();
        if (version !== transferVersion) return;
        jsonField.value = json;
        jsonField.focus({ preventScroll: true });
        announce('Файл открыт. Нажмите кнопку загрузки, чтобы применить уровень.');
    } catch {
        if (version === transferVersion) announce('Не удалось прочитать файл.');
    }
}

async function copyExport() {
    try {
        await navigator.clipboard.writeText(jsonField.value);
        announce('JSON скопирован.');
    } catch {
        jsonField.select();
        announce('JSON выделен. Нажмите Ctrl+C для копирования.');
    }
}

function downloadExport() {
    const url = URL.createObjectURL(new Blob([model.json()], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'omg-level.json';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

canvas.addEventListener('pointerdown', beginGesture);
canvas.addEventListener('pointermove', updateGesture);
canvas.addEventListener('pointerup', finishGesture);
canvas.addEventListener('pointercancel', cancelGesture);
canvas.addEventListener('lostpointercapture', cancelGesture);
for (const [name, field] of Object.entries(fields)) field.addEventListener('change', () => updateProperty(name));
byId('editorPlace').addEventListener('click', () => useTool('place'));
byId('editorSelect').addEventListener('click', () => useTool('select'));
actions.copy.addEventListener('click', () => copyBlocks(false));
actions.cut.addEventListener('click', () => copyBlocks(true));
actions.paste.addEventListener('click', pasteFromToolbar);
actions.duplicate.addEventListener('click', duplicate);
actions.delete.addEventListener('click', removeSelected);
byId('editorImport').addEventListener('click', () => showTransfer('import'));
byId('editorExport').addEventListener('click', () => showTransfer('export'));
byId('editorTransferApply').addEventListener('click', loadTransfer);
byId('editorTransferRead').addEventListener('click', readTransferClipboard);
byId('editorTransferOpen').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', openTransferFile);
byId('editorTransferCopy').addEventListener('click', copyExport);
byId('editorTransferSave').addEventListener('click', downloadExport);
byId('editorTransferClose').addEventListener('click', () => {
    byId(transferMode === 'import' ? 'editorImport' : 'editorExport').focus();
    showTransfer();
});

document.addEventListener('copy', nativeCopy);
document.addEventListener('cut', nativeCopy);
document.addEventListener('paste', event => {
    if (editable(event.target) || gesture) return;
    const text = event.clipboardData?.getData('text/plain') || clipboardText;
    if (!text) return;
    event.preventDefault();
    pasteBlocks(text);
});
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && gesture) {
        cancelGesture();
    } else if (event.key === 'Escape' && transferMode && transfer.contains(event.target)) {
        byId('editorTransferClose').click();
    } else if (!editable(event.target) && !gesture) {
        if ((event.ctrlKey || event.metaKey) && (event.code === 'KeyD' || event.code === 'KeyA')) {
            event.preventDefault();
            if (event.code === 'KeyD' && !event.repeat) duplicate();
            if (event.code === 'KeyA') {
                model.select(model.blocks);
                render();
            }
        } else if (event.key === 'Delete') {
            event.preventDefault();
            removeSelected();
        } else if (event.key === 'Escape') {
            model.select([]);
            render();
        }
    }
});

render();
