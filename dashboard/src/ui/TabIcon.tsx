import type { Tab } from '../navigation.js';

// Line icons on a 24×24 grid, drawn with the text color, so they follow the tab's state.
const PATHS: Record<Tab, string> = {
  // A house.
  home: 'M3 10.5 12 3l9 7.5 M5 9v12h5v-6h4v6h5V9',
  // Money going out and coming in.
  transactions: 'M7 3 3 7l4 4 M3 7h14 M17 13l4 4-4 4 M21 17H7',
  // A price tag.
  categorization: 'M3 3h8l10 10-8 8L3 11z M7.5 7.5h.01',
  // Three sliders.
  settings: 'M4 6h9 M17 6h3 M15 4v4 M4 12h3 M11 12h9 M9 10v4 M4 18h11 M19 18h1 M17 16v4',
  // A pulse line.
  system: 'M3 12h4l3-8 4 16 3-8h4'
};

/** The icon shown with a tab's name. Decorative: the name next to it is what is read out. */
export function TabIcon({ tab }: { tab: Tab }) {
  return (
    <svg className="tab-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[tab]} />
    </svg>
  );
}
