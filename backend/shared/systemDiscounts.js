export const SYSTEM_DISCOUNT_CODE_PREFIX = 'NPTE-SYSTEM-';
export const SYSTEM_OFFER_WINDOW_DAYS = 30;
export const SYSTEM_OFFER_COOLDOWN_DAYS = 14;
export const SYSTEM_OFFER_MAX_IMPRESSIONS = 2;
export const SYSTEM_OFFER_PRACTICE_DAYS = 2;
export const SYSTEM_OFFER_ACTIVITY_WINDOW_DAYS = 7;

export const SYSTEM_DISCOUNTS = Object.freeze({
  welcome: Object.freeze({ name: 'Welcome offer', audience: 'new_users', percent: '10.00' }),
  renewal: Object.freeze({ name: 'Expired plan offer', audience: 'returning_buyers', percent: '10.00' }),
});
