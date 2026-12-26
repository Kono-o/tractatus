/** Who made this, and where to find it. Everything that says so reads it from here. */
const repo = 'https://github.com/Kono-o/tractatus';
export const MAKER = { name: 'Arya', handle: 'Kono-o', href: 'https://github.com/Kono-o', face: '/maker.webp' };
export const SOURCE = repo;
export const ISSUES = `${repo}/issues`;
/** Always the newest version of the Android app. */
export const LATEST = `${repo}/releases/latest`;

/** A report that already says what it was seen on. */
export const reportHref = (where: string) => `${ISSUES}/new?body=${encodeURIComponent(`\n\n\nTractatus ${__APP_VERSION__}, ${where}`)}`;
