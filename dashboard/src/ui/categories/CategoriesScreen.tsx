import { ruleFromTransaction, wouldChange } from '../../categories/categories-view.js';
import { useCategoryTransactions } from '../../categories/useCategoryTransactions.js';
import { useWorkbench } from '../../categories/useWorkbench.js';
import { RulesSection } from './RulesSection.js';
import { TransactionsSection } from './TransactionsSection.js';

/**
 * Categories tab (admins only, ADR-012): the rule workbench on top (kept in this browser),
 * the transactions to test it on below. Rules reach the server only with Apply.
 */
export function CategoriesScreen() {
  const bench = useWorkbench();
  const list = useCategoryTransactions();

  const apply = () => {
    const pending = bench.pendingChanges;
    const affected = wouldChange(list.all ?? [], bench.rules).length;
    const question =
      `Apply these rules as version ${bench.liveVersion + 1}?\n\n` +
      `${pending.added} added, ${pending.removed} removed, ${pending.changed} changed.\n` +
      `${affected} transaction${affected === 1 ? '' : 's'} would change category (manual ones never do).`;
    if (window.confirm(question)) {
      void bench.apply();
    }
  };

  return (
    <main className="page wide">
      <h1>Categories</h1>
      <RulesSection
        {...bench}
        canEvaluate={list.all !== undefined && bench.loaded}
        onEvaluate={() => list.all && bench.evaluate(list.all, list.selected)}
        canAdjust={list.all !== undefined && bench.loaded && list.selected.size > 0}
        onAdjust={() => list.all && void bench.adjust(list.all, list.selected)}
        onApply={apply}
      />
      <TransactionsSection
        {...list}
        rules={bench.rules}
        onAddRule={(tx) => bench.edit([...bench.rules, ruleFromTransaction(tx, bench.rules)])}
      />
    </main>
  );
}
