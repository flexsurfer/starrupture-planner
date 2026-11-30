import type { PersonalLocker } from '../snapshot';
import { handle } from './handles';

const interiors = '/Game/Chimera/Buildings/Interiors/';
const lockers = new Map<string, PersonalLocker['type']>([
    [interiors + 'PersonalStorage/DA_PersonalStorage.DA_PersonalStorage', 'regular'],
    [interiors + 'PersonalStorageBig/DA_PersonalStorageBig.DA_PersonalStorageBig', 'large'],
    [interiors + 'PersonalStorage/PersonalStorage_NonDeconstructible/DA_PersonalStorage_NonDeconstructible.DA_PersonalStorage_NonDeconstructible', 'built-in'],
]);

export const lockerType = (asset: string) => lockers.get(asset);
export const hubAsset = '/Game/Chimera/Buildings/Hub/DA_Hub.DA_Hub';

export function record(value: unknown): Record<string, unknown> | null {
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

/** Only the locker's back socket and its direct stability neighbours identify a host. */
export function linkHandles(value: unknown): number[] {
    const values = record(value)?.values;
    if (!Array.isArray(values)) return [];
    return values.map(entry => handle(record(entry)?.iD)).filter(id => id !== null);
}
export function backSocket(value: unknown): unknown {
    return record(record(value)?.socketConnections)?.backSocket;
}
