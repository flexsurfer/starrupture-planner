import { isValidDataVersion } from '@/features/app-shell/data-version';
import type { SaveGameData } from './game-data';
import { isStorageQuantity, isValidSaveBounds, type SaveBounds, type SaveSnapshot, type SaveBuildingConfiguration, type SaveStorageSpace } from './snapshot';
import type { SaveWorkspace, SaveWorkspaceSelection } from './types';
import { decodeSaveWorkspaces, isCompressedSaveStorage, prepareSaveWorkspacesStorage, saveStorageDataBytes } from './storage-codec';
import { MAX_SAVE_WORKSPACES, MAX_SAVES_BYTES, MAX_WORKSPACE_BYTES, SaveWorkspaceLimitError } from './storage-limits';

export { MAX_SAVE_WORKSPACES, MAX_SAVES_BYTES, MAX_WORKSPACE_BYTES, SaveWorkspaceLimitError } from './storage-limits';
export { localStorageBytes, saveCollectionStorageBytes, saveWorkspaceStorageBytes } from './storage-codec';

type Parser<T> = (value: unknown) => T;
const invalid = (): never => { throw new Error('Invalid My Saves storage schema'); };
const text: Parser<string> = value => typeof value === 'string' && value.length <= 512 ? value : invalid();
const number: Parser<number> = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : invalid();
const integer: Parser<number> = value => Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) < 4294967295 ? Number(value) : invalid();
const nullable = <T>(parse: Parser<T>): Parser<T | null> => value => value === null ? null : parse(value);
const oneOf = <const T extends readonly (string | number)[]>(...values: T): Parser<T[number]> =>
    value => values.includes(value as T[number]) ? value as T[number] : invalid();
const array = <T>(parse: Parser<T>, limit = 100_000): Parser<T[]> => value =>
    Array.isArray(value) && value.length <= limit ? value.map(parse) : invalid();
const object = <T extends Record<string, Parser<unknown>>>(shape: T): Parser<{ [K in keyof T]: ReturnType<T[K]> }> => value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
    const source = value as Record<string, unknown>;
    return Object.fromEntries(Object.entries(shape).map(([key, parse]) => [key, parse(source[key])])) as { [K in keyof T]: ReturnType<T[K]> };
};
const id: Parser<string> = value => typeof value === 'string' && /^[\w-]{1,128}$/.test(value)
    && !['__proto__', 'prototype', 'constructor'].includes(value) ? value : invalid();
const record = <T>(parse: Parser<T>, limit: number, keyParser = id): Parser<Record<string, T>> => value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid();
    const entries = Object.entries(value);
    if (entries.length > limit) return invalid();
    return Object.fromEntries(entries.map(([key, entry]) => [keyParser(key), parse(entry)]));
};
const itemId = id;
const storageQuantity: Parser<number> = value => isStorageQuantity(value) ? value : invalid();
const storageSpace: Parser<SaveStorageSpace> = value => {
    const space = object({ freeByItem: record(entry => entry === 0 ? 0 : storageQuantity(entry), 1000),
        flexibleSlots: integer, unrestrictedSlots: integer })(value);
    if (space.unrestrictedSlots > space.flexibleSlots) return invalid();
    if (space.flexibleSlots > space.unrestrictedSlots && Object.values(space.freeByItem).filter(free => free > 0).length < 2) return invalid();
    return space;
};
const coordinate: Parser<number> = value => typeof value === 'number' && Number.isFinite(value) ? value : invalid();
const position = object({ x: coordinate, y: coordinate, z: coordinate });
const bounds: Parser<SaveBounds | null> = value => {
    if (value === null) return null;
    const parsed = object({ min: position, max: position })(value);
    return isValidSaveBounds(parsed) ? parsed : invalid();
};
const configuration: Parser<SaveBuildingConfiguration> = value => {
    const kind = object({ kind: text })(value).kind;
    switch (kind) {
        case 'production': return object({ kind: oneOf('production'), recipeId: nullable(text) })(value);
        case 'extractor': return object({ kind: oneOf('extractor'), itemId: nullable(itemId), nodePurity: nullable(oneOf('impure', 'normal', 'pure', 'not-applicable')) })(value);
        case 'dispatcher': return object({ kind: oneOf('dispatcher'), itemId: nullable(itemId), receiverId: nullable(integer) })(value);
        case 'launcher': return object({ kind: oneOf('launcher'), itemId: nullable(itemId) })(value);
        case 'storage': {
            const config = object({ kind: oneOf('storage'), items: record(storageQuantity, 1000),
                complete: entry => typeof entry === 'boolean' ? entry : invalid(), space: nullable(storageSpace) })(value);
            if (config.space && (!config.complete || Object.entries(config.space.freeByItem)
                .some(([id, free]) => free === 0 && !Object.hasOwn(config.items, id)))) return invalid();
            return config;
        }
        default: return object({ kind: oneOf('receiver', 'other') })(value);
    }
};
const personalLockers = array(object({
    id: integer, name: nullable(text), type: oneOf('regular', 'large', 'built-in'),
    habitat: nullable(object({ id: integer, name: nullable(text), type: oneOf('habitat', 'habitat_large', 'hub') })),
    items: record(storageQuantity, 1000), complete: value => typeof value === 'boolean' ? value : invalid(),
}));
const snapshotParser: Parser<SaveSnapshot> = object({
    schemaVersion: oneOf(1),
    gameData: object({ version: value => typeof value === 'string' && isValidDataVersion(value) ? value : invalid(),
        revision: value => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value) ? value : invalid() }),
    savedAt: nullable(text),
    cores: array(object({ id: integer, spawnTimeSeconds: number, name: nullable(text), powerNetworkId: nullable(integer), position, bounds,
        level: nullable(integer),
        buildings: array(object({ id: integer, buildingTypeId: id, name: nullable(text), powerNetworkId: nullable(integer), position, configuration })),
    })),
});

/** Whitelist and detach at import/hydration boundaries; enforce references before adoption. */
export function normalizeSaveSnapshot(value: unknown): SaveSnapshot {
    const snapshot = snapshotParser(value);
    const lockers = (value as Record<string, unknown>).personalStorage;
    if (lockers !== undefined) snapshot.personalStorage = personalLockers(lockers);
    const buildings = snapshot.cores.flatMap(core => core.buildings);
    const entities = [...snapshot.cores, ...buildings, ...(snapshot.personalStorage ?? [])];
    if (entities.length > 100_000 || new Set(entities.map(entity => entity.id)).size !== entities.length) invalid();
    const byId = new Map(buildings.map(building => [building.id, building]));
    const receivers = new Set<number>();
    for (const building of buildings) {
        const config = building.configuration;
        if (config.kind === 'production' && config.recipeId !== null && !config.recipeId.startsWith(`${building.buildingTypeId}:`)) invalid();
        if (config.kind === 'dispatcher' && config.receiverId !== null) {
            if (byId.get(config.receiverId)?.configuration.kind !== 'receiver' || receivers.has(config.receiverId)) invalid();
            receivers.add(config.receiverId);
        }
    }
    return snapshot;
}

const workspaceParser: Parser<SaveWorkspace> = object({
    schemaVersion: oneOf(1), id, name: value => {
        const name = text(value).trim();
        return name.length > 0 && name.length <= 120 ? name : invalid();
    },
    snapshot: normalizeSaveSnapshot,
});
export const jsonBytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
// Only collections prepared for immediate runtime adoption enter this one-use handoff.
// Weak keys do not retain abandoned imports or runtimes without persistence attached.
const preparedImports = new WeakMap<Record<string, SaveWorkspace>, ReturnType<typeof prepareSaveWorkspacesStorage>>();
export function serializeSaveWorkspaces(workspaces: Record<string, SaveWorkspace>) {
    const prepared = preparedImports.get(workspaces);
    if (prepared !== undefined) {
        preparedImports.delete(workspaces);
        return prepared;
    }
    if (Object.keys(workspaces).length > MAX_SAVE_WORKSPACES) throw new SaveWorkspaceLimitError();
    const encoded = prepareSaveWorkspacesStorage(workspaces);
    if (saveStorageDataBytes(encoded) > MAX_SAVES_BYTES) throw new SaveWorkspaceLimitError();
    return encoded;
}
export function assertSaveStorageLimits(workspaces: Record<string, SaveWorkspace>) {
    serializeSaveWorkspaces(workspaces);
}
function parseWorkspace(value: unknown): SaveWorkspace {
    const workspace = workspaceParser(value);
    const isDemo = (value as { isDemo?: unknown }).isDemo;
    if (isDemo !== undefined && isDemo !== true) invalid();
    if (isDemo) workspace.isDemo = true;
    return workspace;
}
export function normalizeSaveWorkspace(value: unknown): SaveWorkspace {
    return normalizeSaveWorkspaceWithStorage(value).workspace;
}
/** Prepare once; the caller must transfer the workspace without modifying it. */
export function normalizeSaveWorkspaceWithStorage(value: unknown) {
    const workspace = parseWorkspace(value);
    const storage = prepareSaveWorkspacesStorage({ [workspace.id]: workspace });
    const storageBytes = saveStorageDataBytes(storage);
    if (storageBytes > MAX_WORKSPACE_BYTES) throw new SaveWorkspaceLimitError();
    return { workspace, storage, storageBytes };
}
/** Adopt the returned collection as-is so Persist can consume its checked representation. */
export function prepareSaveWorkspaceCollection(workspaces: Record<string, SaveWorkspace>, prepared: ReturnType<typeof normalizeSaveWorkspaceWithStorage>) {
    const next = { ...workspaces, [prepared.workspace.id]: prepared.workspace };
    const count = Object.keys(next).length;
    if (count > MAX_SAVE_WORKSPACES) throw new SaveWorkspaceLimitError();
    const storage = count === 1 ? prepared.storage : serializeSaveWorkspaces(next);
    if (saveStorageDataBytes(storage) > MAX_SAVES_BYTES) throw new SaveWorkspaceLimitError();
    preparedImports.set(next, storage);
    return next;
}
function parseWorkspaces(value: unknown): Record<string, SaveWorkspace> {
    const workspaces = record(parseWorkspace, MAX_SAVE_WORKSPACES)(value);
    for (const [key, workspace] of Object.entries(workspaces)) if (workspace.id !== key) invalid();
    return workspaces;
}
export function normalizeSaveWorkspaces(value: unknown): Record<string, SaveWorkspace> {
    const workspaces = parseWorkspaces(value);
    assertSaveStorageLimits(workspaces);
    return workspaces;
}
export function deserializeSaveWorkspaces(value: unknown): Record<string, SaveWorkspace> {
    const workspaces = parseWorkspaces(decodeSaveWorkspaces(value));
    // Compressed input already passed its encoded/decoded bounds. Legacy input uses its original JSON budget.
    // Loading validates the stored representation without recompressing it into a different representation.
    if (!isCompressedSaveStorage(value) && saveStorageDataBytes(workspaces) > MAX_SAVES_BYTES) throw new SaveWorkspaceLimitError();
    return workspaces;
}
export const normalizeSavesOrder = (value: unknown) => [...new Set(array(id, MAX_SAVE_WORKSPACES)(value))];
export const normalizeSavesActiveId = nullable(id);
export const normalizeSavesSelections = record<SaveWorkspaceSelection>(object({ coreId: nullable(integer) }), MAX_SAVE_WORKSPACES);

/** Check new imports/selections against loaded state, separately from storage hydration. */
export function validateSaveSnapshotCatalog(snapshot: SaveSnapshot, version: string, data: SaveGameData): void {
    if (!data.metadata || snapshot.gameData.version !== version || snapshot.gameData.revision !== data.metadata.revision) return invalid();
    for (const locker of snapshot.personalStorage ?? []) {
        if (Object.keys(locker.items).some(id => !data.items.has(id) && !/^I_[\w-]+$/.test(id))) invalid();
    }
    for (const building of snapshot.cores.flatMap(core => core.buildings)) {
        const config = building.configuration;
        if (!data.buildings.has(building.buildingTypeId) || data.metadata.kinds[building.buildingTypeId] !== config.kind) invalid();
        if ('itemId' in config && config.itemId !== null && !data.items.has(config.itemId)) invalid();
        if (config.kind === 'storage' && [config.items, config.space?.freeByItem]
            .some(counts => counts && Object.keys(counts).some(id => !data.items.has(id)))) invalid();
        if (config.kind === 'production' && config.recipeId !== null && data.recipes.get(config.recipeId)?.buildingId !== building.buildingTypeId) invalid();
    }
}
