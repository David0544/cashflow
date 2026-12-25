/** The CSS class that colors an amount by its tone (amountTone): red out, green in, none for zero. */
export const toneClass = (tone: 'out' | 'in' | undefined): string => (tone ? `money-${tone}` : '');
