import { useState } from 'react';
import { appIds } from '@/app/uklad/catalog';
import { useSubscription } from '@/app/uklad/bindings';
import { useTranslation, type Translator } from '@/shared/i18n';
import { ItemImage } from '@/shared/ui';
import type { LockerGroup } from '../personal-storage';
import { StorageItemSearch } from './StorageItemSearch';
import { useCardTablePreview } from './useCardTablePreview';

const habitatNames = { habitat: 'Habitat', habitat_large: 'Large Habitat', hub: 'Starting Hub' };
const lockerNames = { regular: 'Personal Storage', large: 'Large Personal Storage', 'built-in': 'Personal Storage' };

function habitatLabel(habitat: LockerGroup['habitat'], t: Translator) {
    return habitat ? `${habitat.name ? habitat.name + ' · ' : ''}${habitatNames[habitat.type]} #${habitat.id}`
        : t('Unknown habitat');
}

function coreLabels(cores: LockerGroup['cores'], t: Translator) {
    return cores.map(core => core.name ?? t('Core {number}', { number: core.number })).join(' + ');
}

function LockerCard({ locker, filtering }: { locker: LockerGroup['lockers'][number]; filtering: boolean }) {
    const { t, formatNumber } = useTranslation();
    const { tableId, visibleRows, toggleButton } = useCardTablePreview(locker.items, filtering ? locker.items.length : 5);
    const type = lockerNames[locker.type];
    const label = locker.name || type;
    return <article aria-label={`${label} #${locker.id}`} className="card min-w-0 bg-base-200">
        <div className="card-body gap-2 p-4">
            <header>
                <h3 className="wrap-anywhere text-sm font-semibold">{label}</h3>
                <p className="text-xs text-base-content/65">{locker.name && type + ' · '}#{locker.id}</p>
            </header>
            {visibleRows.length > 0 && <table id={tableId} className="save-report-table">
                <thead><tr><th scope="col" className="text-left">{t('Item')}</th>
                    <th scope="col" className="text-right">{t('Stored')}</th></tr></thead>
                <tbody>{visibleRows.map(item => <tr key={item.id}>
                    <th scope="row" className="text-left font-medium"><span className="flex items-center gap-2">
                        {item.hasIcon && <span aria-hidden="true"><ItemImage itemId={item.id} item={{ name: item.name }} size="small" /></span>}
                        {item.name}</span></th>
                    <td className="text-right tabular-nums">{formatNumber(item.quantity)}</td>
                </tr>)}</tbody>
            </table>}
            {!filtering && (!locker.complete || !locker.items.length) && <p className="text-xs text-base-content/70">
                {t(locker.complete ? 'Storage is empty.' : 'Some storage quantities could not be read.')}
            </p>}
            {toggleButton}
        </div>
    </article>;
}

export function SavePersonalStorage({ workspaceId }: { workspaceId: string }) {
    const groups = useSubscription([appIds.subscriptions.SAVES_PERSONAL_STORAGE, workspaceId]);
    const { t } = useTranslation();
    const [query, setQuery] = useState('');
    const search = query.trim().toLowerCase();
    const visibleGroups = useSubscription([appIds.subscriptions.SAVES_PERSONAL_STORAGE_SEARCH, workspaceId, search]);
    if (!groups?.length) return <p className="py-10 text-center text-sm text-base-content/60">
        {t(groups === null ? 'Import the save again to see its personal storage.' : 'No personal storage found in this save.')}
    </p>;
    return <div className="save-report space-y-6">
        <StorageItemSearch query={query} onChange={setQuery} />
        {search && groups.some(group => group.lockers.some(locker => !locker.complete)) &&
            <p className="text-xs text-(--save-warning-ink)">{t('Some storage quantities could not be read.')}</p>}
        {visibleGroups.length === 0 && <p role="status" className="py-6 text-sm text-base-content/65">{t('No matching items.')}</p>}
        {visibleGroups.map(({ habitat, cores, lockers }) =>
            <section key={habitat?.id ?? 'unknown'}>
                <header className="mb-2">
                    <h2 className="wrap-anywhere text-base font-semibold">{habitatLabel(habitat, t)}</h2>
                    {cores.length > 0 && <p className="text-xs text-base-content/65">
                        {coreLabels(cores, t)}
                    </p>}
                </header>
                <div className="save-report-grid">{lockers.map(locker => <LockerCard key={locker.id} locker={locker} filtering={!!search} />)}</div>
            </section>)}</div>;
}
