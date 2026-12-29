import { accountNumberFor } from './accountNumber.js';

export const VOICE_RECORDING_KEY = /^voice_([1-9]\d*)_([a-f0-9]{20})$/;
export const STORAGE_ACCOUNT_NUMBER = /^[1-9]\d{11}$/;

export function recordingAccountNumber(owner) {
  return STORAGE_ACCOUNT_NUMBER.test(owner?.accountNumber) ? String(owner.accountNumber) : accountNumberFor(owner ?? {});
}

export function accountRecordingFilename(filename, assetKey) {
  const token = VOICE_RECORDING_KEY.exec(assetKey)?.[2];
  const dot = filename.lastIndexOf('.');
  const stem = filename.slice(0, dot);
  if (!token || dot < 1) return null;
  const suffix = `__recording_${token}`;
  if (stem.endsWith(suffix)) return filename;
  if (!stem.endsWith(`__${assetKey}`)) return null;
  return stem.slice(0, -assetKey.length - 2) + suffix + filename.slice(dot);
}
