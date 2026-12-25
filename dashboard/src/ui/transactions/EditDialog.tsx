import type { ReactNode } from 'react';

interface Props {
  title: ReactNode;
  /** Under the title, e.g. a transaction's amount and date. */
  summary?: ReactNode;
  /** The buttons at the bottom, always in view. */
  footer: ReactNode;
  children: ReactNode;
  onCancel: () => void;
}

/**
 * The frame of the Transactions tab's edit windows (one transaction, or the selection): a title,
 * sections (DialogSection) that scroll, and a footer that stays in view. A click outside cancels.
 */
export function EditDialog({ title, summary, footer, children, onCancel }: Props) {
  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog edit-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-dialog-title" onClick={(event) => event.stopPropagation()}>
        <header className="edit-dialog-head">
          <h2 id="edit-dialog-title" dir="auto">
            {title}
          </h2>
          {summary}
        </header>
        <div className="edit-dialog-body">{children}</div>
        <footer className="edit-dialog-foot">{footer}</footer>
      </div>
    </div>
  );
}

/** A part of an edit window, under a small gray title, as the filter card's; `aside` goes beside it. */
export function DialogSection({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="dialog-section">
      <h3 className="section-title">
        {title}
        {aside}
      </h3>
      {children}
    </section>
  );
}
