import type { SmsLoginSite } from './sms-login.js';

/**
 * Banks that send an SMS code to an unknown device, by companyId, with how to log in to
 * them once and pass that check (ADR-017). To add one: describe its login page here and add
 * its companyId to DEVICE_TRUST_COMPANIES in functions/src/commands/api.ts, which shows the
 * dashboard's Trust device button (trust-sites.test.ts checks both lists match). Its
 * scrapes then restore the saved trust with no further change.
 */
export const TRUST_SITES: Record<string, SmsLoginSite> = {
  hapoalim: {
    origin: 'https://login.bankhapoalim.co.il',
    loginUrl: 'https://login.bankhapoalim.co.il/cgi-bin/poalwwwc?reqName=getLogonPage',
    // Login selectors as in israeli-bank-scrapers' Hapoalim scraper.
    fields: [
      { selector: '#userCode', credential: 'userCode' },
      { selector: '#password', credential: 'password' }
    ],
    submit: '.login-btn',
    // The SMS box opens over the login page without changing its URL. Selectors from
    // israeli-bank-scrapers PR #1200, which handled the same box.
    sms: {
      form: 'form.auth-otp-login',
      inputs: 'form.auth-otp-login input[type="text"]',
      submit: '.btn-red_1',
      error: '.errors-rb .error-message, .auth-otp-login .error'
    },
    homePaths: ['/portalserver/HomePage', '/ng-portals-bt/rb/he/homepage', '/ng-portals/rb/he/homepage']
  }
};
