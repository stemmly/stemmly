/** „1 Person“ / „3 Personen“ — Zahl mit passender Ein- oder Mehrzahl. */
export const n = (count: number, one: string, other: string) => `${count} ${count === 1 ? one : other}`;
