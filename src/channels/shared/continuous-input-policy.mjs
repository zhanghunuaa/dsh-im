// Caps and behaviour of the ready/go (continuous input) collector. The
// collector itself lives in ./continuous-input.mjs; keeping the numbers and
// their validation in one dependency-free module lets the Host RPC, the client
// settings form and the collector agree on what a valid configuration is.
//
// A batch counts three things: how many inbound messages it collected, how
// many images those messages carried, and how many files. Enterprise WeChat
// media URLs expire after five minutes, so every collected attachment is
// downloaded up front: these caps also bound how much memory an open batch can
// hold. Raise them deliberately.
//
// newSessionOnReady keeps the historical behaviour (the first "ready" is an
// implicit /new) when true. Turning it off lets an operator drop extra context
// into the Session that is already bound to the chat.

export const CONTINUOUS_INPUT_LIMIT_MAX = Object.freeze({
  messageLimit: 1000,
  imageLimit: 100,
  fileLimit: 100,
});

export const DEFAULT_CONTINUOUS_INPUT_SETTINGS = Object.freeze({
  messageLimit: 50,
  imageLimit: 8,
  fileLimit: 8,
  newSessionOnReady: true,
});

function toInteger(value) {
  if (typeof value === 'string' && /^\d+$/.test(value.trim())) return Number(value.trim());
  return value;
}

/**
 * The three numeric caps. Every key is required so a stored document can never
 * half-apply: messageLimit, imageLimit and fileLimit must all be positive safe
 * integers within CONTINUOUS_INPUT_LIMIT_MAX.
 */
export function normalizeContinuousInputLimits(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const limits = {};
  for (const [key, max] of Object.entries(CONTINUOUS_INPUT_LIMIT_MAX)) {
    const number = toInteger(value[key]);
    if (!Number.isSafeInteger(number) || number < 1 || number > max) return null;
    limits[key] = number;
  }
  return Object.freeze(limits);
}

/**
 * The full settings document: the three caps plus the session switch. The
 * switch defaults to true when absent, so documents written before it existed
 * keep the behaviour they had.
 */
export function normalizeContinuousInputSettings(value) {
  const limits = normalizeContinuousInputLimits(value);
  if (!limits) return null;
  const newSessionOnReady = value.newSessionOnReady === undefined
    ? true : value.newSessionOnReady;
  if (typeof newSessionOnReady !== 'boolean') return null;
  return Object.freeze({ ...limits, newSessionOnReady });
}

/** Normalize whatever the settings provider returned, falling back to defaults. */
export function continuousInputSettings(settings = DEFAULT_CONTINUOUS_INPUT_SETTINGS) {
  const normalized = normalizeContinuousInputSettings(settings);
  if (!normalized) throw new TypeError('Invalid continuous input settings');
  return normalized;
}
