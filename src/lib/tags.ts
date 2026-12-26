import { dashed } from './address';

/** As the database spells them: lower case, words joined by dashes, 30 characters. It has the last word. */
export const cleanTag = (raw: string): string => dashed(raw).slice(0, 30).replace(/-+$/, '');

export const MAX_TAGS = 5;
