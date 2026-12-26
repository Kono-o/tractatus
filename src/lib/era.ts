/** Goes up whenever this reader changes something, so that whatever was read before it is read again. */
let now = 0;
export const era = (): number => now;
export const outdate = (): void => void now++;
