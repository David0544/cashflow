import { describe, expect, it } from 'vitest';
import { he } from './he.js';

const m = he.transactions;

describe('Hebrew counted sentences', () => {
  it('says "one" in words and counts the rest', () => {
    expect(m.resetDone(1)).toBe('תנועה אחת אופסה למצב "לא סווג".');
    expect(m.resetDone(3)).toBe('3 תנועות אופסו למצב "לא סווג".');
    expect(m.saveWithRule(1)).toBe('שמירה (כלל: תנועה אחת)');
  });

  it('asks Categorize about rows set by hand: one, some, or all', () => {
    expect(m.resetManualQuestion(1, 1)).toBe('לתנועה שנבחרה יש קטגוריה שנקבעה ידנית. לאפס גם אותה?');
    expect(m.resetManualQuestion(1, 4)).toBe('לאחת מתוך 4 התנועות שנבחרו יש קטגוריה שנקבעה ידנית. לאפס גם אותה?');
    expect(m.resetManualQuestion(2, 4)).toBe('ל-2 מתוך 4 התנועות שנבחרו יש קטגוריה שנקבעה ידנית. לאפס גם אותן?');
    expect(m.resetManualQuestion(3, 3)).toBe('לכל 3 התנועות שנבחרו יש קטגוריה שנקבעה ידנית. לאפס גם אותן?');
  });

  it('asks Reset, naming the rows set by hand', () => {
    expect(m.resetQuestion(2, 0)).toBe('לאפס 2 תנועות למצב "לא סווג"? משיכת התנועות הבאה תסווג אותן שוב לפי מפת השמות.');
    expect(m.resetQuestion(1, 1)).toContain('תנועה אחת למצב "לא סווג"? יש לה קטגוריה שנקבעה ידנית.');
    expect(m.resetQuestion(3, 3)).toContain('לכולן יש');
    expect(m.resetQuestion(3, 1)).toContain('לאחת מהן יש');
  });
});

describe('Hebrew settings', () => {
  it('names bank login fields in Hebrew, and keeps a name it does not know', () => {
    expect(he.settings.fieldLabel('Password')).toBe('סיסמה');
    expect(he.settings.fieldLabel('PIN')).toBe('PIN');
  });
});

describe('Hebrew categorization sentences', () => {
  const c = he.categorization;

  it('joins "and" to a word, and with a hyphen to a number', () => {
    expect(c.usedBy(1, 1)).toBe('כלל אחד ותנועה אחת משתמשים בה.');
    expect(c.usedBy(2, 5)).toBe('2 כללים ו-5 תנועות משתמשים בה.');
    expect(c.moved(1, 3, 'Pizza', null)).toBe('כלל אחד ו-3 תנועות הועברו מ-"Pizza" אל ללא תת-קטגוריה.');
  });

  it('describes a rule condition in Hebrew order', () => {
    const say = he.rules.describe;
    expect(`${say.memoHas('"yossi"')}${say.and}${say.amountRange('500', '800')}`).toBe('הפירוט מכיל "yossi" וסכום \u2066500\u2069 עד \u2066800\u2069');
    expect(he.rules.saved(1, 4)).toBe('כלל אחד נשמר; 4 תנועות עודכנו.');
  });
});
