const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent);
/** The names of the two keys that shortcuts start with, as this computer calls them. */
export const MOD = mac ? '⌘' : 'Ctrl';
export const ALT = mac ? '⌥' : 'Alt';
