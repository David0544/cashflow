import { useState } from 'react';
import type { Classification } from '../../../../functions/src/categorization/api.js';
import type { NameMap } from '../../../../functions/src/categorization/names.js';
import { useLanguage } from '../../i18n/LanguageProvider.js';
import { labelIn } from '../../i18n/language.js';
import { categoryRows } from '../../transactions/categories-view.js';
import type { useCategories } from '../../transactions/useCategories.js';
import { CategoryDialog } from './CategoryDialog.js';
import { NewCategoryDialog } from './NewCategoryDialog.js';
import { SubCategoryDialog } from './SubCategoryDialog.js';

interface Props {
  /** The list, loaded by the Categorization tab (its rules dialog uses it too). */
  list: ReturnType<typeof useCategories>;
  /** Loaded by the Categorization tab for its rules; undefined while loading. */
  names?: NameMap;
  classifications?: readonly (Classification | null | undefined)[];
  /** The category the rules below are filtered to; '' for none. */
  picked: string;
  /** Click a category to filter the rules to it; click it again to clear. */
  onPick: (categoryId: string) => void;
}

/**
 * The Categorization tab's categories table (ADR-016): each category with its
 * sub-categories and how many rules and transactions use them. Edit opens the category's
 * dialog (name, description, add a sub-category, remove the category once unused, ADR-019);
 * clicking a sub-category opens its own (rename, move what uses it to another, remove it
 * once unused). "Add category" adds one. Collapsible, so the rules below are in reach.
 */
export function CategoriesSection({ list, names, classifications, picked, onPick }: Props) {
  const { language } = useLanguage();
  const [open, setOpen] = useState(true);
  const [chosen, setChosen] = useState<{ category: string; sub: string }>();
  const [editing, setEditing] = useState<string>();
  const [adding, setAdding] = useState(false);
  const rows = names && classifications ? categoryRows(list.doc, names, classifications) : undefined;
  const chosenRow = rows?.find((row) => row.id === chosen?.category);
  const chosenSub = chosenRow?.subCategories.find((sub) => sub.id === chosen?.sub);
  const editingRow = rows?.find((row) => row.id === editing);

  return (
    <section>
      <div className="section-header">
        <h2>Categories</h2>
        <div className="actions">
          <button onClick={() => setAdding(true)}>Add category</button>
          <button onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Show'}</button>
        </div>
      </div>
      {list.error && <p className="error">{list.error}</p>}
      {list.busy && <p className="muted">Saving…</p>}
      {list.message && <p className="muted">{list.message}</p>}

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
                      <div className="section-header">
                        <strong>
                          {labelIn(row, language)}
                          {row.excludeFromTotals && (
                            <span className="badge" title="Home counts it in no total, and the AI never picks it">
                              not in totals
                            </span>
                          )}
                        </strong>
                        <button
                          type="button"
                          title={`Rename ${row.label}, change its description, add a sub-category, or remove it`}
                          onClick={(event) => {
                            event.stopPropagation();
                            setEditing(row.id);
                          }}
                        >
                          Edit
                        </button>
                      </div>
                      <div className="muted">{row.description}</div>
                    </td>
                    <td>
                      {row.subCategories.length === 0 ? (
                        <span className="muted">—</span>
                      ) : (
                        <span className="chips">
                          {row.subCategories.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              className={sub.listed ? 'badge chip' : 'badge chip invited'}
                              title={`${sub.listed ? '' : 'Not in the list · '}${sub.rules} rules · ${sub.transactions} transactions. Click to move or remove.`}
                              onClick={(event) => {
                                event.stopPropagation();
                                setChosen({ category: row.id, sub: sub.id });
                              }}
                            >
                              {labelIn(sub, language)} {sub.transactions}
                            </button>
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

      {adding && <NewCategoryDialog onEdit={(request) => void list.edit(request)} onClose={() => setAdding(false)} />}
      {editingRow && <CategoryDialog category={editingRow} onEdit={(request) => void list.edit(request)} onClose={() => setEditing(undefined)} />}
      {chosenRow && chosenSub && (
        <SubCategoryDialog category={chosenRow} sub={chosenSub} onEdit={(request) => void list.edit(request)} onClose={() => setChosen(undefined)} />
      )}
    </section>
  );
}
