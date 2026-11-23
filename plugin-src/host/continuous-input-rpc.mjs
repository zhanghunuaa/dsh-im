import { normalizeContinuousInputSettings, CONTINUOUS_INPUT_LIMIT_MAX } from '../../src/channels/shared/continuous-input-policy.mjs';

export const CONTINUOUS_INPUT_ENDPOINTS = Object.freeze({
  get: 'settings.continuous-input.get',
  set: 'settings.continuous-input.set',
});

const INVALID_MESSAGE = '连续消息收集设置无效：消息数 ' + '1-' + CONTINUOUS_INPUT_LIMIT_MAX.messageLimit
  + '、图片数 1-' + CONTINUOUS_INPUT_LIMIT_MAX.imageLimit
  + '、文件数 1-' + CONTINUOUS_INPUT_LIMIT_MAX.fileLimit + ' 需为正整数，新会话开关需为布尔值。';
const UNAVAILABLE_MESSAGE = '无法读取或保存连续消息设置，请稍后重试。';

/**
 * Ready/go collector settings. The store also keeps a synchronous snapshot for
 * the bridge, so saving here is enough for the next batch to pick the new
 * values.
 */
export function createContinuousInputRpcHandler(store) {
  return async (endpoint, payload, signal) => {
    const object = payload && typeof payload === 'object' && !Array.isArray(payload);
    const keys = object ? Object.keys(payload) : [];
    const valid = object && (endpoint === CONTINUOUS_INPUT_ENDPOINTS.get
      ? keys.length === 0
      // The full document: the three caps plus the session switch. A partial
      // payload would otherwise be silently completed from the defaults.
      : endpoint === CONTINUOUS_INPUT_ENDPOINTS.set
        && keys.length === 4
        && Boolean(normalizeContinuousInputSettings(payload)));
    if (!valid) return { ok: false, error: { code: 'bad-request', message: INVALID_MESSAGE } };
    if (signal?.aborted) return { ok: false, error: { code: 'cancelled', message: 'Request cancelled.' } };
    try {
      const value = endpoint === CONTINUOUS_INPUT_ENDPOINTS.get
        ? await store.get() : await store.set(payload);
      return { ok: true, value };
    } catch {
      return { ok: false, error: { code: 'continuous-input-settings-unavailable', message: UNAVAILABLE_MESSAGE } };
    }
  };
}
