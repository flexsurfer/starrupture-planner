/** Keep card metadata and the original row order while matching the full inventory. */
export function filterStorageCards<Card extends { items: { name: string }[] }>(cards: Card[], query: string): Card[] {
    const needle = query.trim().toLowerCase();
    if (!needle) return cards;
    return cards.flatMap(card => {
        const items = card.items.filter(item => item.name.toLowerCase().includes(needle));
        return items.length ? [{ ...card, items }] : [];
    });
}
