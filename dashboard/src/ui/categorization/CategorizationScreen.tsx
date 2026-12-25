import { useState } from 'react';
import {
  describeMemoRules,
  describeRule,
  EMPTY_RULE_FILTERS,
  filterRuleLines,
  mapLines,
  type RuleFilters
} from '../../transactions/rules-view.js';
import { NO_SUB_CATEGORY, subCategoriesOf } from '../../transactions/categories-view.js';
import { useCategoryList } from '../../transactions/CategoriesProvider.js';
import { useRules } from '../../transactions/useRules.js';
import { useT } from '../../i18n/LanguageProvider.js';
import { RulesDialog } from '../transactions/RulesDialog.js';
import { sourceOf } from '../transactions/RuleSection.js';
import { CategoriesSection } from './CategoriesSection.js';

/**
 * Categorization tab (admins only): the categories (ADR-016), then the rules (ADR-015):
 * every name in the name map with its rule, who set it, and how many transactions it has,
 * all live. Each name's Edit opens its rule in a dialog (the same rule section as the
 * transaction dialog's); so does a double-click on the row. Clicking a category filters the rules.
 */
export function CategorizationScreen() {
  const t = useT();
  const m = t.categorization;
  const data = useRules();
  const list = useCategoryList();
  const { names, all, saving, error, message } = data;
  const [filters, setFilters] = useState<RuleFilters>(EMPTY_RULE_FILTERS);
  // The name whose rule is being edited.
  const [editing, setEditing] = useState<string>();
  const lines = names && all ? mapLines(names, all) : undefined;
  const rows = filterRuleLines(lines ?? [], filters);
  const editingLine = lines?.find((line) => line.name === editing);
  const setFilter = (change: Partial<RuleFilters>) => setFilters((current) => ({ ...current, ...change }));
  const byYou = lines?.filter((line) => line.entry?.byUser).length ?? 0;

  return (
    <main className="page wide">
      <h1>{m.title}</h1>
      <CategoriesSection
        list={list}
        names={names}
        classifications={all?.map((tx) => tx.classification)}
        picked={filters.rule}
        onPick={(rule) => setFilter({ rule: rule as RuleFilters['rule'], subCategory: '' })}
      />

      <div className="section-header">
        <h2>{m.rules}</h2>
        {lines && (
          <span className="muted">
            {m.ruleCounts(lines.length, byYou)}
          </span>
        )}
      </div>

      <div className="form-row">
        <label className="field">
          {m.name}
          <input dir="auto" value={filters.text} placeholder={m.contains} onChange={(event) => setFilter({ text: event.target.value })} />
        </label>
        <label className="field">
          {m.setBy}
          <select value={filters.setBy} onChange={(event) => setFilter({ setBy: event.target.value as RuleFilters['setBy'] })}>
            <option value="">{t.common.all}</option>
            <option value="ai">{t.rules.sources.ai}</option>
            <option value="user">{t.rules.sources.you}</option>
          </select>
        </label>
        <label className="field">
          {m.rule}
          <select value={filters.rule} onChange={(event) => setFilter({ rule: event.target.value as RuleFilters['rule'], subCategory: '' })}>
            <option value="">{t.common.all}</option>
            <option value="ask">{t.rules.ask}</option>
            {list.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {m.subCategory}
          <select
            value={filters.subCategory}
            disabled={filters.rule === '' || filters.rule === 'ask'}
            title={m.pickCategoryFirst}
            onChange={(event) => setFilter({ subCategory: event.target.value })}
          >
            <option value="">{t.common.all}</option>
            <option value={NO_SUB_CATEGORY}>{m.noSubCategory}</option>
            {subCategoriesOf(list.categories, filters.rule).map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {saving && <p className="muted">{m.savingRule}</p>}
      {error && <p className="error">{error}</p>}
      {message && <p className="muted">{message}</p>}

      {!lines ? (
        <p className="muted">{t.common.loading}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{m.name}</th>
                <th>{m.rule}</th>
                <th>{m.setBy}</th>
                <th className="amount">{m.transactions}</th>
                <th className="amount">{m.manual}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((line) => (
                <tr
                  key={line.name}
                  // A double-click opens the rule, as Edit does, without selecting the row's text.
                  onMouseDown={(event) => event.detail > 1 && event.preventDefault()}
                  onDoubleClick={(event) => !saving && !(event.target as HTMLElement).closest('button') && setEditing(line.name)}
                >
                  <td dir="auto">{line.sample}</td>
                  <td>
                    {describeRule(line.entry, list.categories, t.rules)}
                    {describeMemoRules(line.entry, list.categories, t.rules).map((text, index) => (
                      <div key={index} className="muted small" dir="auto">
                        {text}
                      </div>
                    ))}
                  </td>
                  <td>
                    <span className="badge">{sourceOf(line, t.rules)}</span>
                  </td>
                  <td className="amount">{line.history}</td>
                  <td className="amount muted">{line.manualHistory || '—'}</td>
                  <td>
                    <button className="link small" disabled={saving} title={m.editRuleHint} onClick={() => setEditing(line.name)}>
                      {m.edit}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted">
        {m.shown(rows.length, lines?.length ?? 0)}
      </p>

      {editingLine && all && (
        <RulesDialog
          key={editingLine.name}
          line={editingLine}
          all={all}
          categories={list.categories}
          onCancel={() => setEditing(undefined)}
          onApply={(edits) => {
            setEditing(undefined);
            void data.editRules(edits);
          }}
        />
      )}
    </main>
  );
}
