import { filterStorageCards } from './filter-storage-cards';
import type { SaveGameData } from './game-data';
import type { SaveCoreReference, SaveOverview } from './overview';
import type { LockerHabitat, PersonalLocker } from './snapshot';

interface LockerView extends Omit<PersonalLocker, 'items' | 'habitat'> {
    items: { id: string; name: string; quantity: number; hasIcon: boolean }[];
}

export interface LockerGroup {
    habitat: LockerHabitat | null;
    cores: SaveCoreReference[];
    lockers: LockerView[];
}

export function groupPersonalStorage(overview: SaveOverview, data: SaveGameData): LockerGroup[] | null {
    const lockers = overview.workspace.snapshot.personalStorage;
    if (!lockers) return null;
    const coverage = new Map(overview.buildingDetails.map(detail => [detail.instance.id, detail.cores]));
    const groups = new Map<number | null, LockerGroup>();
    for (const { habitat, items, ...locker } of lockers) {
        const id = habitat?.id ?? null;
        let group = groups.get(id);
        if (!group) {
            group = { habitat, cores: habitat ? coverage.get(habitat.id) ?? [] : [], lockers: [] };
            groups.set(id, group);
        }
        group.lockers.push({ ...locker, items: Object.entries(items).map(([id, quantity]) => {
            const catalog = data.items.get(id);
            const name = catalog?.name ?? id.replace(/^I_/, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2');
            return { id, quantity, name, hasIcon: !!catalog };
        }).sort((a, b) => a.name.localeCompare(b.name)) });
    }
    return [...groups.values()].sort((a, b) => (a.habitat?.id ?? Infinity) - (b.habitat?.id ?? Infinity));
}

export function filterLockerGroups(groups: LockerGroup[], query: string): LockerGroup[] {
    if (!query.trim()) return groups;
    return groups.flatMap(group => {
        const lockers = filterStorageCards(group.lockers, query);
        return lockers.length ? [{ ...group, lockers }] : [];
    });
}
