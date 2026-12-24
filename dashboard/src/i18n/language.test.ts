import { describe, expect, it } from 'vitest';
import { directionOf, initialsOf, labelIn, languageFromBrowser, localizedCategories, pickLanguage } from './language.js';

describe('languageFromBrowser', () => {
  it('takes the first language spoken, by its base code', () => {
    expect(languageFromBrowser(['he-IL', 'en-US'])).toBe('he');
    expect(languageFromBrowser(['fr-FR', 'en-GB'])).toBe('en');
    expect(languageFromBrowser(['iw'])).toBe('he');
    expect(languageFromBrowser(['fr'])).toBe('en');
    expect(languageFromBrowser([])).toBe('en');
  });
});

describe('pickLanguage', () => {
  it('prefers the saved language, then the cached one, then the browser', () => {
    expect(pickLanguage('en', 'he', ['he'])).toBe('en');
    expect(pickLanguage(undefined, 'he', ['en'])).toBe('he');
    expect(pickLanguage('fr', null, ['he-IL'])).toBe('he');
  });
});

describe('directionOf', () => {
  it('is right-to-left for Hebrew only', () => {
    expect(directionOf('he')).toBe('rtl');
    expect(directionOf('en')).toBe('ltr');
  });
});

describe('labelIn', () => {
  it('shows the Hebrew name in Hebrew when there is one', () => {
    expect(labelIn({ label: 'Groceries', labelHe: 'מכולת' }, 'he')).toBe('מכולת');
    expect(labelIn({ label: 'Groceries', labelHe: 'מכולת' }, 'en')).toBe('Groceries');
    expect(labelIn({ label: 'Groceries' }, 'he')).toBe('Groceries');
    expect(labelIn({ label: 'Groceries', labelHe: '' }, 'he')).toBe('Groceries');
  });
});

describe('localizedCategories', () => {
  const list = [
    {
      id: 'restaurants',
      label: 'Restaurants',
      labelHe: 'מסעדות',
      description: 'd',
      subCategories: [
        { id: 'Cafe', label: 'Cafe', labelHe: 'קפה' },
        { id: 'Bar', label: 'Bar', labelHe: 'בר' },
        { id: 'Pizza', label: 'Pizza' }
      ]
    }
  ];

  it('shows Hebrew names, sorted (Hebrew first), keeping ids and English fallbacks', () => {
    const [restaurants] = localizedCategories(list, 'he');
    expect(restaurants!.label).toBe('מסעדות');
    expect(restaurants!.subCategories.map((sub) => [sub.id, sub.label])).toEqual([
      ['Bar', 'בר'],
      ['Cafe', 'קפה'],
      ['Pizza', 'Pizza']
    ]);
  });

  it('leaves the list as it is in English', () => {
    expect(localizedCategories(list, 'en')).toBe(list);
  });
});

describe('initialsOf', () => {
  it('takes up to two initials from a name or an email', () => {
    expect(initialsOf('Dana Levi')).toBe('DL');
    expect(initialsOf('dana.levi@example.com')).toBe('DL');
    expect(initialsOf('dana')).toBe('D');
    expect(initialsOf('דנה לוי')).toBe('דל');
  });
});
