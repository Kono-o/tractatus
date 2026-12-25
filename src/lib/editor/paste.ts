/** Conservative on purpose: prose that merely contains an asterisk must paste as it was written. */
const BLOCK = [/^#{1,6} \S/m, /^\s*[-*+] \S.*\n\s*[-*+] \S/m, /^\s*1[.)] \S.*\n\s*2[.)] \S/m, /^> \S/m, /^(```|~~~)/m, /^\$\$/m, /^\[\^[^\]]+\]: /m, /^\s*[-*+] \[[ xX]\] /m, /^(-{3,}|\*{3,})$/m];
const INLINE = [/\*\*[^\s*][^*\n]*\*\*/, /\[[^\]\n]+\]\((https?:|\/|#|mailto:)[^)\s]*\)/, /!\[[^\]\n]*\]\([^)\s]+\)/, /==[^\s=][^=\n]*==/, /(?<!`)`[^`\n]+`(?!`)/];

export const looksLikeMarkdown = (text: string): boolean => [...BLOCK, ...INLINE].some((pattern) => pattern.test(text.replace(/\r\n?/g, '\n')));
