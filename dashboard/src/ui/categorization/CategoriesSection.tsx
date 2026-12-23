import { useState } from 'react';
import type { Classification } from '../../../../functions/src/categorization/api.js';
import type { NameMap } from '../../../../functions/src/categorization/names.js';
import { categoryRows } from '../../transactions/categories-view.js';
import { useCategories } from '../../transactions/useCategories.js';

interface Props {
  /** Loaded by the Categorization tab for its rules; undefined while loading. */
  names?: NameMap;
  classifications?: readonly (Classification | null | undefined)[];
  /** The category the rules below are filtered to; '' for none. */
  picked: string;
  /** Click a category to filter the rules to it; click it again to clear. */
  onPick: (categoryId: string) => void;
}

/**
 * The Categorization tab's categories table (ADR-016), read-only for now: each category
 * with its sub-categories and how many rules and transactions use them. Collapsible, so
 * the rules below are in reach.
 */
export function CategoriesSection({ names, classifications, picked, onPick }: Props) {
  const { doc, loaded, importing, error, message, importList } = useCategories();
  const [open, setOpen] = useState(true);
  const rows = names && classifications ? categoryRows(doc, names, classifications) : undefined;

  return (
    <section>
      <div className="section-header">
        <h2>Categories</h2>
        <span className="action-group">
          {loaded && !doc && (
            <button disabled={importing} title="Create the list from the categories and the sub-categories in use" onClick={() => void importList()}>
              {importing ? 'Importing…' : 'Import categories'}
            </button>
          )}
          <button onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>
        </span>
      </div>
      {loaded && !doc && <p className="muted">Not imported yet: the built-in categories show, without their sub-categories.</p>}
      {error && <p className="error">{error}</p>}
      {message && <p className="muted">{message}</p>}

      {open &&
        (!rows ? (
          <p className="muted">Loading…</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Sub-categories</th>
                  <th className="amount">Rules</th>
                  <th className="amount">Transactions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr
                    key={row.id}
                    className={picked === row.id ? 'selectable selected' : 'selectable'}
                    title={picked === row.id ? 'Show the rules of every category' : `Show only the rules of ${row.label}`}
                    onClick={() => onPick(picked === row.id ? '' : row.id)}
                  >
                    <td>
                      <strong>{row.label}</strong>
                      <div className="muted">{row.description}</div>
                    </td>
                    <td>
                      {row.subCategories.length === 0 ? (
                        <span className="muted">—</span>
                      ) : (
                        <span className="chips">
                          {row.subCategories.map((sub) => (
                            <span
                              key={sub.id}
                              className={sub.listed ? 'badge' : 'badge invited'}
                              title={`${sub.listed ? '' : 'Not in the list yet · '}${sub.rules} rules · ${sub.transactions} transactions`}
                            >
                              {sub.label} {sub.transactions}
                            </span>
                          ))}
                        </span>
                      )}
                    </td>
                    <td className="amount">{row.rules}</td>
                    <td className="amount">{row.transactions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </section>
  );
}
