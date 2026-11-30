import { useRef } from 'react';
import { useTranslation } from '@/shared/i18n';

export function StorageItemSearch({ query, onChange }: { query: string; onChange: (query: string) => void }) {
    const { t } = useTranslation();
    const input = useRef<HTMLInputElement>(null);
    return <div className="flex items-center gap-2">
        <input ref={input} type="search" className="input input-sm w-full max-w-xs [&::-webkit-search-cancel-button]:hidden"
            aria-label={t('Find item')} placeholder={t('Find item')} autoComplete="off" value={query}
            onChange={event => onChange(event.target.value)}
            onKeyDown={event => { if (event.key === 'Escape') onChange(''); }} />
        {query && <button type="button" className="btn btn-ghost btn-sm" onClick={() => {
            onChange('');
            input.current?.focus();
        }}>{t('Clear search')}</button>}
    </div>;
}
