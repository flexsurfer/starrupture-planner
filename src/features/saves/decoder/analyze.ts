import type { LockerHabitat, PersonalLocker, SaveBuilding, SaveBuildingConfiguration, SaveCore, SaveSnapshot, SavePosition } from '../snapshot';
import { backSocket, hubAsset, linkHandles, lockerType, record } from './personal-storage';
import { fragmentFields } from './fragments';
import { readCoreBounds } from './core-bounds';
import { readLauncherItem } from './launchers';
import { readStorageInventory } from './inventory';
import type { SaveBuildingMapping } from './mappings';
import { selectedRecipe } from './recipes';
import { assertSaveImportLimit, SaveImportError, type SaveImportComplexityDiagnostic } from '../import-error';
import { MAX_SAVE_POWER_NETWORK_RECORDS } from '../import-limits';
import { entityId, handle } from './handles';
import type { SaveDecodeContext } from './types';

type RecordValue = Record<string, unknown>;
const number = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;
function text(value: unknown, subcode: SaveImportComplexityDiagnostic['subcode'], max = 512): string | null {
    if (typeof value !== 'string' || !value.length) return null;
    assertSaveImportLimit(subcode, value.length, max);
    return value;
}
function position(value: unknown): SavePosition {
    const point = record(value);
    const x = number(point?.x), y = number(point?.y), z = number(point?.z);
    if (x === null || y === null || z === null) throw new SaveImportError('position');
    return { x, y, z };
}
function spawnTime(fragments: string[]): number {
    const prefix = '/Script/AuActorPlacement.AuAPMassFragment';
    const matches = fragments.filter(fragment => fragment.startsWith(`${prefix}(`));
    const value = matches.length === 1 ? fragmentFields(matches[0], prefix)?.get('SpawnServerTimeSeconds') : undefined;
    if (!value || !/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(value) || !Number.isFinite(Number(value))) {
        throw new SaveImportError('core-identity');
    }
    return Number(value);
}

function configuration(mapping: SaveBuildingMapping, fragments: string[], context: SaveDecodeContext): SaveBuildingConfiguration {
    const asset = selectedRecipe(fragments);
    const knownItem = (id: string | null) => id && context.itemIds.has(id) ? id : null;
    if (mapping.extractor) {
        const recipe = asset ? mapping.extractor.recipes.get(asset) : undefined;
        return { kind: 'extractor', itemId: knownItem(recipe?.itemId ?? null), nodePurity: recipe?.purity ?? null };
    }
    if (mapping.role === 'dispatcher') return { kind: 'dispatcher', itemId: null, receiverId: null };
    if (mapping.role === 'receiver') return { kind: 'receiver' };
    if (mapping.role === 'launcher') return { kind: 'launcher', itemId: knownItem(readLauncherItem(fragments, context.mappings.items)) };
    if (context.storageBuildingIds.has(mapping.id)) return readStorageInventory(fragments, context);
    if (context.mappings.recipes.has(mapping.id)) {
        const recipe = asset ? context.mappings.recipes.get(mapping.id)?.get(asset) : undefined;
        return { kind: 'production', recipeId: recipe?.catalogRecipeId ?? null };
    }
    return { kind: 'other' };
}

/** A unique known grid is useful app data; missing or conflicting evidence stays unknown. */
function powerNetworks(mass: RecordValue): Map<number, number | null> {
    const nodes = Object.values(record(record(mass.electricitySubsystemState)?.nodeData) ?? {});
    assertSaveImportLimit('power-network-records', nodes.length, MAX_SAVE_POWER_NETWORK_RECORDS);
    const result = new Map<number, number | null>();
    for (const value of nodes) {
        const node = record(value);
        const id = handle(record(node?.handle)?.iD);
        if (id === null) continue;
        const network = handle(record(node?.subGraph)?.subGraphId);
        result.set(id, result.has(id) && result.get(id) !== network ? null : network);
    }
    return result;
}

function coreLevels(itemData: RecordValue): Map<number, number | null> {
    const entries = record(itemData.BaseCoreReplicationHelperSaveData)?.baseCoreSaveData;
    const result = new Map<number, number | null>();
    if (!Array.isArray(entries)) return result;
    assertSaveImportLimit('core-level-records', entries.length, 100_000);
    for (const value of entries) {
        const entry = record(value);
        const id = handle(record(entry?.baseCore)?.iD);
        if (id === null) continue;
        const level = handle(entry?.upgradeLevel);
        result.set(id, result.has(id) && result.get(id) !== level ? null : level);
    }
    return result;
}

function connectTransport(itemData: RecordValue, buildings: SaveBuilding[], context: SaveDecodeContext): void {
    const raw = record(itemData.CrPackageTransportReplicator)?.senderConnections;
    if (raw === undefined) return;
    const connections = record(raw);
    if (!connections) throw new SaveImportError('transport');
    const entries = Object.entries(connections);
    assertSaveImportLimit('transport-records', entries.length, 100_000);
    const byId = new Map(buildings.map(building => [building.id, building]));
    const receivers = new Set<number>();
    for (const [key, value] of entries) {
        const sender = byId.get(entityId(key) ?? -1);
        const link = record(value);
        if (!sender || sender.configuration.kind !== 'dispatcher' || !link) throw new SaveImportError('transport');
        const config = sender.configuration;
        const item = text(link.item, 'transport-item-chars', 2048);
        const itemId = item ? context.mappings.items.get(item) : undefined;
        config.itemId = itemId && context.itemIds.has(itemId) ? itemId : null;
        const rawReceiver = record(link.receiver)?.iD;
        if (rawReceiver === 4294967295) continue;
        const receiverId = handle(rawReceiver);
        if (receiverId === null || byId.get(receiverId)?.configuration.kind !== 'receiver' || receivers.has(receiverId)) {
            throw new SaveImportError('transport');
        }
        receivers.add(receiverId);
        config.receiverId = receiverId;
    }
}

/** Project decoded save data straight into the app contract. No source records escape. */
export function analyzeSave(value: unknown, context: SaveDecodeContext): SaveSnapshot {
    if (context.mappings.dataVersion !== context.dataVersion) {
        throw new SaveImportError('mapping-version');
    }
    const root = record(value), itemData = record(root?.itemData), mass = record(itemData?.Mass);
    const entities = record(mass?.entities);
    if (!root || !itemData || !mass || !entities) throw new SaveImportError('structure');
    // The supported container has no explicit format version; do not guess at a different schema.
    if (root.version !== undefined) throw new SaveImportError('mapping-version');
    const entries = Object.entries(entities);
    assertSaveImportLimit('entity-records', entries.length, 100_000);
    const names = record(record(itemData.CrBuildingCustomNameSubsystem)?.customNames);
    const networks = powerNetworks(mass);
    const levels = coreLevels(itemData);
    const cores: SaveCore[] = [];
    const buildings: SaveBuilding[] = [];
    const personalStorage: PersonalLocker[] = [];
    const habitats = new Map<number, LockerHabitat>();
    const ids = new Set<number>();
    for (const [key, value] of entries) {
        const entity = record(value), spawn = record(entity?.spawnData);
        const asset = text(spawn?.entityConfigDataPath, 'entity-asset-chars', 2048);
        const mapping = asset ? context.mappings.buildings.get(asset) : undefined;
        const locker = asset && lockerType(asset);
        if (!locker && asset !== hubAsset && (!mapping || !context.buildingIds.has(mapping.id))) continue;
        const id = entityId(key);
        if (id === null || ids.has(id)) throw new SaveImportError(mapping?.role === 'core' ? 'core-identity' : 'structure');
        ids.add(id);
        const fragments = Array.isArray(entity?.fragmentValues) ? entity.fragmentValues.filter((value): value is string => typeof value === 'string') : [];
        assertSaveImportLimit('entity-fragment-count', fragments.length, 4096);
        for (const fragment of fragments) assertSaveImportLimit('entity-fragment-chars', fragment.length, 1024 * 1024);
        const name = text(names?.[key], 'building-name-chars');
        if (locker) {
            const { items, complete } = readStorageInventory(fragments, context, 'personal');
            personalStorage.push({ id, name, type: locker, habitat: null, items, complete });
            continue;
        }
        if (asset === hubAsset) {
            habitats.set(id, { id, name, type: 'hub' });
        } else if (mapping?.id === 'habitat' || mapping?.id === 'habitat_large') {
            habitats.set(id, { id, name, type: mapping.id });
        }
        if (!mapping || !context.buildingIds.has(mapping.id)) continue;
        const common = { id, name, powerNetworkId: networks.get(id) ?? null,
            position: position(record(spawn?.transform)?.translation) };
        if (mapping.role === 'core') {
            const core: SaveCore = { ...common, spawnTimeSeconds: spawnTime(fragments), level: levels.get(id) ?? null,
                bounds: readCoreBounds(fragments), buildings: [] };
            cores.push(core);
        } else {
            buildings.push({ ...common, buildingTypeId: mapping.id, configuration: configuration(mapping, fragments, context) });
        }
    }
    cores.sort((a, b) => a.id - b.id);
    buildings.sort((a, b) => a.id - b.id);
    if (buildings.length && !cores.length) throw new SaveImportError('position');
    assertSaveImportLimit('building-core-comparisons', buildings.length * cores.length, 10_000_000);
    for (const entry of buildings) {
        // All Cores participate. Exact ties choose the lowest Core ID, independently of source order.
        let nearest = cores[0], closest = Infinity;
        for (const candidate of cores) {
            const distance = Math.hypot(entry.position.x - candidate.position.x, entry.position.y - candidate.position.y, entry.position.z - candidate.position.z);
            if (!Number.isFinite(distance)) throw new SaveImportError('position');
            if (distance < closest) { nearest = candidate; closest = distance; }
        }
        nearest.buildings.push(entry);
    }
    const stability = record(mass.stabilitySubsystemState);
    const connections = record(stability?.customConnectionData);
    const neighbours = record(record(stability?.graphData)?.neighbours);
    for (const locker of personalStorage) {
        const key = `(ID=${locker.id})`;
        for (const link of [backSocket(connections?.[key]), neighbours?.[key]]) {
            const candidates = new Set(linkHandles(link).filter(id => habitats.has(id)));
            if (!candidates.size) continue;
            if (candidates.size === 1) locker.habitat = habitats.get([...candidates][0])!;
            break;
        }
    }
    personalStorage.sort((a, b) => a.id - b.id);
    connectTransport(itemData, buildings, context);
    return { schemaVersion: 1, gameData: { version: context.dataVersion, revision: context.mappings.mappingRevision },
        savedAt: text(root.timestamp, 'timestamp-chars'), cores, personalStorage };
}
