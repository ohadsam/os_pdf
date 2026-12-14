// Optional phone-lock gate (fingerprint / face / screen lock) before saved signatures and details are used. Only in the Android app; the setting is off by default.
import { getLock } from './store.js';
import { authenticate, isNative } from './native.js';
import { t } from './i18n.js';
export const unlock = async () => (!getLock() || !isNative() ? true : authenticate(t('lock.reason')));
