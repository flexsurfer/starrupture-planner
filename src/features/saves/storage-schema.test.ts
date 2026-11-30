import { createSaveWorkspace } from './workspace';
import { analyzeSave } from './decoder/analyze';
import { extractionContext, saveFixture, saveLookups, storageFixture } from './decoder/test-fixture';
// @vitest-environment node
import { expect, it } from 'vitest';
import { assertSaveStorageLimits, jsonBytes, localStorageBytes, MAX_SAVES_BYTES, MAX_WORKSPACE_BYTES, normalizeSaveWorkspace, normalizeSaveWorkspaces, saveCollectionStorageBytes, SaveWorkspaceLimitError, validateSaveSnapshotCatalog } from './storage-schema';
import { workspaceAtStorageBytes, workspaceWithRandomNames } from './storage-test-fixture';

it('round-trips detached Core bounds and requires explicit nullable bounds', () => {
    const workspace = createSaveWorkspace('one', 'World', analyzeSave(saveFixture(), extractionContext));
    const normalized = normalizeSaveWorkspace(workspace);
    expect(normalized).toEqual(workspace);
    expect(normalized.snapshot.cores[0].bounds?.min).not.toBe(workspace.snapshot.cores[0].bounds?.min);
    workspace.snapshot.cores[0].bounds!.min.x = -100;
    expect(normalized.snapshot.cores[0].bounds?.min.x).toBe(-10);
    const legacy = JSON.parse(JSON.stringify(workspace));
    delete legacy.snapshot.cores[0].bounds;
    legacy.snapshot.cores[1].bounds = null;
    expect(() => normalizeSaveWorkspace(legacy)).toThrow();
});

it.each([
    {}, { min: { x: 0, y: 0, z: 0 } },
    { min: { x: -10, y: -10, z: -10 }, max: { x: Infinity, y: 10, z: 10 } },
    { min: { x: -10, y: -10, z: -10 }, max: { x: '10', y: 10, z: 10 } },
    { min: { x: 20, y: -10, z: -10 }, max: { x: 10, y: 10, z: 10 } },
    { min: { x: -10, y: -10, z: 10 }, max: { x: 10, y: 10, z: 10 } },
    { min: { x: -1e308, y: -10, z: -10 }, max: { x: 1e308, y: 10, z: 10 } },
])('rejects corrupt stored Core bounds: %j', bounds => {
    const workspace = createSaveWorkspace('one', 'World', analyzeSave(saveFixture(), extractionContext));
    Object.assign(workspace.snapshot.cores[0], { bounds });
    expect(() => normalizeSaveWorkspace(workspace)).toThrow();
});

it('round-trips only finite XYZ coordinates and detaches them from imported data', () => {
    const workspace = createSaveWorkspace('one', 'World', analyzeSave(saveFixture(), extractionContext));
    workspace.snapshot.cores[0].position = { x: -123.75, y: 40.25, z: -5 };
    workspace.snapshot.cores[0].buildings[0].position = { x: -123.75, y: 40.25, z: 1500 };
    const normalized = normalizeSaveWorkspace(JSON.parse(JSON.stringify(workspace)));
    expect(normalized).toEqual(workspace);
    expect(normalized.snapshot.cores[0].position).not.toBe(workspace.snapshot.cores[0].position);
    for (const value of [undefined, null, { x: 1, y: 2 }, { x: Infinity, y: 0, z: 0 }, { x: 0, y: NaN, z: 0 }, { x: 0, y: 0, z: '1' }]) {
        const copy = structuredClone(workspace);
        Object.assign(copy.snapshot.cores[0], { position: value });
        expect(() => normalizeSaveWorkspace(copy)).toThrow();
        Object.assign(copy.snapshot.cores[0], { position: workspace.snapshot.cores[0].position });
        Object.assign(copy.snapshot.cores[0].buildings[0], { position: value });
        expect(() => normalizeSaveWorkspace(copy)).toThrow();
    }
});

it('counts UTF-16 code units for storage, including surrogate pairs, separately from UTF-8 JSON bytes', () => {
    expect(localStorageBytes('a')).toBe(6);
    expect(localStorageBytes('界')).toBe(6);
    expect(localStorageBytes('😀')).toBe(8);
    expect(jsonBytes('界')).toBe(5);
});

it('validates stored item IDs and quantities before adopting a workspace', () => {
    const workspace = createSaveWorkspace('one', 'World', analyzeSave(storageFixture(), extractionContext));
    const config = workspace.snapshot.cores.flatMap(core => core.buildings).find(building => building.id === 50)!.configuration;
    if (config.kind !== 'storage') throw new Error('Expected storage fixture');
    for (const quantity of [-1, 0, 1.25, Infinity, 2 ** 32]) {
        config.items = { helium: quantity };
        expect(() => normalizeSaveWorkspace(workspace)).toThrow();
    }
    config.items = { constructor: 1 };
    expect(() => normalizeSaveWorkspace(workspace)).toThrow();
    config.items = { unknown: 1 };
    expect(() => validateSaveSnapshotCatalog(workspace.snapshot, 'update2_QoL', saveLookups)).toThrow();
    config.items = { helium: 1 };
    const validSpace = { freeByItem: { helium: 99 }, flexibleSlots: 0, unrestrictedSlots: 0 };
    for (const space of [undefined, { freeByItem: {}, flexibleSlots: 1 },
        { ...validSpace, freeByItem: { helium: -1 } }, { ...validSpace, flexibleSlots: 0.5 },
        { ...validSpace, freeByItem: { calcite_sheets: 0 } }, { ...validSpace, unrestrictedSlots: 1 },
        { ...validSpace, flexibleSlots: 1 }]) {
        Object.assign(config, { space });
        expect(() => normalizeSaveWorkspace(workspace)).toThrow();
    }
    config.space = { ...validSpace, freeByItem: { unknown: 15 } };
    expect(() => validateSaveSnapshotCatalog(workspace.snapshot, 'update2_QoL', saveLookups)).toThrow();
});

it('accepts a save above the old JSON budget when its compressed representation fits', () => {
    const workspace = workspaceAtStorageBytes(4 * 1024 * 1024);
    expect(localStorageBytes(workspace)).toBeGreaterThan(MAX_SAVES_BYTES);
    expect(saveCollectionStorageBytes({ one: workspace })).toBeLessThan(MAX_SAVES_BYTES);
    expect(normalizeSaveWorkspace(workspace)).toEqual(workspace);
    expect(() => assertSaveStorageLimits({ one: workspace })).not.toThrow();
    expect(normalizeSaveWorkspaces({ one: workspace })).toEqual({ one: workspace });
});

it('rejects a single save exceeding the compressed budget during import, serialization and hydration', () => {
    const workspace = workspaceWithRandomNames(4000);
    expect(saveCollectionStorageBytes({ one: workspace })).toBeGreaterThan(MAX_SAVES_BYTES);
    expect(() => normalizeSaveWorkspace(workspace)).toThrow(SaveWorkspaceLimitError);
    expect(() => assertSaveStorageLimits({ one: workspace })).toThrow(SaveWorkspaceLimitError);
    expect(() => normalizeSaveWorkspaces({ one: workspace })).toThrow(SaveWorkspaceLimitError);
});

it('drops obsolete geometry metadata before applying the workspace storage limit', () => {
    const expected = workspaceAtStorageBytes(MAX_WORKSPACE_BYTES);
    const stored = structuredClone(expected);
    Object.assign(stored.snapshot.cores[0].buildings[0], {
        placement: { variant: 'Smelter/DA_Smelter.DA_Smelter', rotation: { x: 0, y: 0, z: 0, w: 1 }, scale: { x: 1, y: 1, z: 1 } },
        footprint: [{ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 0, y: 500 }],
    });
    expect(localStorageBytes(stored)).toBeGreaterThan(MAX_WORKSPACE_BYTES);
    expect(normalizeSaveWorkspace(JSON.parse(JSON.stringify(stored)))).toStrictEqual(expected);
});

it('rejects a collection above 3 MiB even when every workspace fits, including the Persist envelope', () => {
    const records = Object.fromEntries(['one', 'two'].map((id, index) => [id, workspaceWithRandomNames(1800, id, index + 1)]));
    expect(Object.values(records).every(workspace => saveCollectionStorageBytes({ [workspace.id]: workspace }) <= MAX_WORKSPACE_BYTES)).toBe(true);
    expect(saveCollectionStorageBytes(records)).toBeGreaterThan(MAX_SAVES_BYTES);
    expect(() => normalizeSaveWorkspaces(records)).toThrow(SaveWorkspaceLimitError);
    delete records.two;
    expect(() => normalizeSaveWorkspaces(records)).not.toThrow();
});

it('hydrates saved references before catalogs load and preserves a different valid import revision', () => {
    const workspace = createSaveWorkspace('one', 'World', analyzeSave(saveFixture(), extractionContext));
    workspace.snapshot.gameData = { version: 'earlyaccess', revision: `sha256:${'a'.repeat(64)}` };
    workspace.snapshot.cores[0].buildings[0].buildingTypeId = 'unavailable_building';
    workspace.snapshot.cores[0].buildings[0].configuration = { kind: 'production', recipeId: 'unavailable_building:recipe' };
    expect(normalizeSaveWorkspace(JSON.parse(JSON.stringify(workspace)))).toEqual(workspace);
    workspace.snapshot.gameData.revision = 'invalid';
    expect(() => normalizeSaveWorkspace(workspace)).toThrow();
});

it('preserves the difference between legacy workspaces and saves with no lockers', () => {
    const workspace = createSaveWorkspace('one', 'World', analyzeSave(saveFixture(), extractionContext));
    expect(normalizeSaveWorkspace(workspace).snapshot.personalStorage).toEqual([]);
    delete workspace.snapshot.personalStorage;
    expect(normalizeSaveWorkspace(workspace).snapshot).not.toHaveProperty('personalStorage');
});
