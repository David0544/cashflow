# Localization (Hebrew + right-to-left)

Plan and status for making the dashboard bilingual: English and Hebrew, with a
right-to-left layout in Hebrew. Decisions are in ADR-023 (`docs/DECISIONS.md`).

## Decisions

1. **Own typed dictionary, no library.** `dashboard/src/i18n/en.ts` is the source of truth;
   `he.ts` is typed `Messages` (`typeof en`), so a missing Hebrew string fails `tsc`.
   Plain strings, or functions for text with values (`(count: number) => ...`).
2. **Hebrew category names in Firestore.** Optional `labelHe` next to `label` on each
   category and sub-category in `settings/categories`. Ids and `description` (sent to the
   AI) stay English. Missing `labelHe` shows `label`.
3. **Language saved on the server, per user.** `user_settings/{uid}` `{ language: 'en' | 'he' }`.
   The user reads their own document (rules); the `setLanguage` callable writes it
   (every write goes through Functions, ADR-008). Any user with a role may call it.
   The browser keeps a copy in localStorage only to avoid an English flash on load.
   No document: the browser's language decides.
4. **User menu.** The top bar's name and Sign out button become an avatar (initials)
   button. Its menu shows name, email and role, a language picker, and Sign out.
5. **Right-to-left.** `<html lang dir>` follows the language. CSS uses logical properties
   (`margin-inline-start`, `text-align: start`), so the browser mirrors the layout.
   Amounts and dates stay left-to-right inside Hebrew text (`.amount`: `direction: ltr`).
6. **Dates and amounts keep their current format** (`en-GB`: dd/mm/yyyy, ₪1,234.50),
   which reads the same in Hebrew.
7. **Server messages stay English for now.** Errors from Functions show as they come;
   translating them (return a code, the dashboard translates) is a later step.

## Steps and status

- [x] Functions: `labelHe` on categories and sub-categories (`categorization/api.ts`,
      `categories.ts` parse and apply, unique per list, tests)
- [x] Functions: `preferences` module: `setLanguage` callable, `user_settings/{uid}`
- [x] `firestore.rules`: a user reads their own `user_settings` document
- [x] Dashboard: `i18n/` (dictionary, `LanguageProvider`, `useT()`), `<html lang dir>`
- [x] Dashboard: user menu (avatar, language picker, sign out)
- [x] CSS: logical properties, menu styles, amounts left-to-right
- [x] Category names: show `labelHe` in Hebrew everywhere a category or sub-category
      label shows; Hebrew name fields in the category and sub-category dialogs.
      `CategoriesProvider` hands out `categories` with names in the user's language
      (`localizedCategories`); `doc` stays as stored, for the edit dialogs.
- [x] Translate screens, one at a time (each a separate commit).
  - [x] Shared errors: `describeCallError` and `describeListenError` (`admin/users-view.ts`)
        take `t.errors`; a live read names what it follows by key (`ListenTarget`). Sign-in
        happens before the language is known, so `signInProblem` (`auth/session.ts`) returns
        a code that `SignInScreen` translates. Still English: the messages the functions
        raise on purpose (e.g. "already in the list"), passed through as they come.
  - [x] Shell, sign-in, no-access, tabs
  - [x] Home (`categoryLabel` takes the "not categorized" text; its English default
        keeps untranslated screens working)
  - [x] Transactions (and its dialogs, and the rule editor `RuleSection`, shared with
        Categorization; `draftProblem` returns a code the screen translates)
  - [x] Categorization (categories table and dialogs, rules table, `RulesDialog`; the
        name fields say "English name" in Hebrew. Category descriptions stay as typed:
        there is no Hebrew description field)
  - [x] System (`describeEvent` takes all messages, for `runParts` and `upToDate`).
        Screen text says "the scraper" (ה-Scraper), never "NAS": where it runs may change.
        Durations stay as "2m 14s"; Cloud Build statuses and `nas-update.sh` stay as named.
  - [x] Settings (users, cards, credentials, Scrape… and Trust device… with their
        progress; bank login field names are translated by their English name,
        `settings.fieldLabel`; bank names stay as the functions spell them)
- [x] Docs: DATA_MODEL (`labelHe`, `user_settings`), ADR-023
- [x] Docs: ARCHITECTURE (i18n, user menu, `setLanguage`, `user_settings` read rule)
- [x] Deploy: pushed (functions and rules with 9b6bd30, the screens with b2d8018)

## How to translate a screen

1. Add its strings to `en.ts` under one key per screen (e.g. `home: { ... }`), then the
   same keys to `he.ts` (`tsc` lists what is missing).
2. In components: `const t = useT();` then `t.home.title`.
3. Pure view modules (`*-view.ts`) that build text take the messages as a parameter
   (`messages: Messages`), so they stay React-free and their tests pass `en`.
   Give it English as the default (`m = en.transactions`) so callers not translated yet
   keep working; keep the counting in the module and the sentence in the dictionary.
   Hebrew counts: `count(n, 'תנועה אחת', 'תנועות')` in `he.ts`.
