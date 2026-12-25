import { useState } from 'react';
import { MAX_SUB_CATEGORY_LABEL, type Category, type EditCategoriesRequest } from '../../../../functions/src/categorization/api.js';
import { useLanguage } from '../../i18n/LanguageProvider.js';
import { labelIn } from '../../i18n/language.js';
import type { CategoryRow, SubCategoryRow } from '../../transactions/categories-view.js';
import { HebrewNameField } from './HebrewNameField.js';

interface Props {
  category: CategoryRow;
  sub: SubCategoryRow;
  onEdit: (request: EditCategoriesRequest) => void;
  onClose: () => void;
}

// The "Move to" choice for no sub-category; listed ids are never empty.
const NONE = '';

/**
 * A sub-category of the categories table (ADR-016): rename it (its id stays, so nothing
 * stored changes), "Move to" another of its category (or none), which re-assigns its rules
 * and transactions, and Remove, offered only once nothing uses it. A click outside closes it.
 */
export function SubCategoryDialog({ category, sub, onEdit, onClose }: Props) {
  const { language, t } = useLanguage();
  const m = t.categorization;
  const subName = labelIn(sub, language);
  const targets = category.subCategories.filter((other) => other.listed && other.id !== sub.id);
  const [target, setTarget] = useState(targets[0]?.id ?? NONE);
  const [label, setLabel] = useState(sub.label);
  const [labelHe, setLabelHe] = useState(sub.labelHe);
  const used = sub.rules > 0 || sub.transactions > 0;
  const id: Category = category.id;
  const act = (request: EditCategoriesRequest) => {
    onEdit(request);
    onClose();
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={m.subTitle(subName)} onClick={(event) => event.stopPropagation()}>
        <h2>
          {labelIn(category, language)} · {subName}
        </h2>
        <p className="muted">
          {m.usedBy(sub.rules, sub.transactions)}
          {!sub.listed && m.notListed}
        </p>
        {sub.listed && (
          <form
            className="form-row"
            onSubmit={(event) => {
              event.preventDefault();
              act({ action: 'renameSubCategory', category: id, subCategory: sub.id, label, labelHe });
            }}
          >
            <label className="field">
              {m.englishName}
              <input value={label} maxLength={MAX_SUB_CATEGORY_LABEL} onChange={(event) => setLabel(event.target.value)} />
            </label>
            <HebrewNameField value={labelHe} maxLength={MAX_SUB_CATEGORY_LABEL} onChange={setLabelHe} />
            <button type="submit" disabled={!label.trim() || (label.trim() === sub.label && labelHe.trim() === sub.labelHe)}>
              {m.rename}
            </button>
          </form>
        )}
        {used && (
          <div className="form-row">
            <label className="field">
              {m.moveTo}
              <select value={target} onChange={(event) => setTarget(event.target.value)}>
                {targets.map((other) => (
                  <option key={other.id} value={other.id}>
                    {labelIn(other, language)}
                  </option>
                ))}
                <option value={NONE}>{m.noSubCategory}</option>
              </select>
            </label>
          </div>
        )}
        <div className="actions">
          {used ? (
            <button
              title={m.moveHint}
              onClick={() => act({ action: 'moveSubCategory', category: id, from: sub.id, to: target === NONE ? null : target })}
            >
              {m.move(sub.rules + sub.transactions)}
            </button>
          ) : (
            sub.listed && (
              <button title={m.removeSubHint} onClick={() => act({ action: 'removeSubCategory', category: id, subCategory: sub.id })}>
                {m.remove}
              </button>
            )
          )}
          <button onClick={onClose}>{t.common.cancel}</button>
        </div>
      </div>
    </div>
  );
}
