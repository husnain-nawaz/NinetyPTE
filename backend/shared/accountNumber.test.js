import assert from 'node:assert/strict';
import test from 'node:test';
import { accountKeyFromNumber, accountNumberFor, formatAccountNumber } from './accountNumber.js';

test('issues distinct 12-digit account numbers across the supported key range', () => {
  const keys = [...Array.from({ length: 10_000 }, (_, index) => index + 1), 0xffff_fffe, 0xffff_ffff];
  const numbers = keys.map(id => accountNumberFor({ id }));
  assert.equal(new Set(numbers).size, keys.length);
  numbers.forEach((number, index) => {
    assert.match(number, /^[1-9]\d{11}$/);
    assert.equal(accountKeyFromNumber(formatAccountNumber(number)), keys[index]);
  });
});

test('restarted profiles keep the first account key and other profiles keep distinct numbers', () => {
  const number = accountNumberFor({ id: 6 });
  assert.equal(accountNumberFor({ id: 12, accountNumberKey: 6 }), number);
  assert.equal(accountNumberFor({ id: 23, accountNumberKey: 6 }), number);
  assert.notEqual(accountNumberFor({ id: 12 }), number);
  assert.notEqual(accountNumberFor({ id: 23 }), number);
});

test('rejects missing, legacy, malformed and unassigned-format inputs', () => {
  for (const value of [null, 6, '#000000006', '#100000000000', '5999999999999', '2.5', {}, []]) {
    assert.equal(accountKeyFromNumber(value), null);
  }
  for (const id of [null, 0, -1, 1.5, 0x1_0000_0000]) assert.equal(accountNumberFor({ id }), null);
});
