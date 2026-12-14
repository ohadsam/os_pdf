// Short vibrations for confirmations (capture, saved, warning). Native shell first (works in the app), then the browser API; silent when unsupported or switched off in Settings.
import { getHaptics } from './store.js';
import { hapticNative } from './native.js';
const PATTERNS = { tap: [12], ok: [16, 50, 16], warn: [40, 70, 40] };
export const buzz = (kind = 'tap') => {
  if (!getHaptics() || !PATTERNS[kind]) return false;
  if (hapticNative(kind)) return true;
  try { return typeof navigator.vibrate === 'function' && navigator.vibrate(PATTERNS[kind]); } catch { return false; }
};
