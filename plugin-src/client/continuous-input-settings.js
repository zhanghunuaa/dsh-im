import * as React from 'react';
import { h, localizeTemplate, localizeText } from './i18n.js';
import {
  CONTINUOUS_INPUT_LIMIT_MAX,
  DEFAULT_CONTINUOUS_INPUT_SETTINGS,
  normalizeContinuousInputSettings,
} from '../../src/channels/shared/continuous-input-policy.mjs';

export const CONTINUOUS_INPUT_SETTINGS_ENDPOINTS = Object.freeze({
  get: 'settings.continuous-input.get',
  set: 'settings.continuous-input.set',
});

const FIELDS = [
  ['messageLimit', '每批最多收集消息数'],
  ['imageLimit', '每批最多收集图片数'],
  ['fileLimit', '每批最多收集文件数'],
];

const INVALID_LIMITS_KEY = '连续消息收集上限无效：消息数 1-{messageLimit}、图片数 1-{imageLimit}、文件数 1-{fileLimit}，需为正整数。';
const RANGE_HINT_KEY = '范围：消息 1-{messageLimit}，图片 1-{imageLimit}，文件 1-{fileLimit}。';

function result(value) {
  if (value?.ok === false) {
    throw new Error(localizeText(value.error?.message || '无法读取或保存连续消息设置，请稍后重试。'));
  }
  return value?.ok === true ? value.value : value;
}

function invalidMessage() {
  return localizeTemplate(INVALID_LIMITS_KEY, CONTINUOUS_INPUT_LIMIT_MAX);
}

function rangeHint() {
  return localizeTemplate(RANGE_HINT_KEY, CONTINUOUS_INPUT_LIMIT_MAX);
}

export function ContinuousInputSettings({ rpcCall }) {
  const [values, setValues] = React.useState(DEFAULT_CONTINUOUS_INPUT_SETTINGS);
  const [phase, setPhase] = React.useState('loading');
  const [error, setError] = React.useState(null);
  const [saved, setSaved] = React.useState(false);
  const mounted = React.useRef(false);
  const saving = React.useRef(false);
  const id = React.useId();
  const load = React.useCallback(async (signal) => {
    setPhase('loading');
    setError(null);
    try {
      const settings = normalizeContinuousInputSettings(
        result(await rpcCall(CONTINUOUS_INPUT_SETTINGS_ENDPOINTS.get, {}, signal)),
      );
      if (signal?.aborted || !mounted.current) return;
      if (!settings) throw new Error('连续消息设置返回了无法识别的响应。');
      setValues(settings);
      setPhase('ready');
    } catch (caught) {
      if (signal?.aborted || !mounted.current) return;
      setError(caught?.message || '无法读取连续消息设置，请稍后重试。');
      setPhase('error');
    }
  }, [rpcCall]);
  React.useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void load(controller.signal);
    return () => { mounted.current = false; controller.abort(); };
  }, [load]);
  const save = async (event) => {
    event.preventDefault();
    if (saving.current || phase !== 'ready') return;
    const settings = normalizeContinuousInputSettings(values);
    setSaved(false);
    if (!settings) {
      setError(invalidMessage());
      return;
    }
    saving.current = true;
    setPhase('saving');
    setError(null);
    try {
      const response = result(await rpcCall(CONTINUOUS_INPUT_SETTINGS_ENDPOINTS.set, settings));
      const confirmed = normalizeContinuousInputSettings(response);
      if (!confirmed) throw new Error('连续消息设置返回了无法识别的响应。');
      if (mounted.current) { setValues(confirmed); setSaved(true); }
    } catch (caught) {
      if (mounted.current) setError(caught?.message || '无法保存连续消息设置，请稍后重试。');
    } finally {
      saving.current = false;
      if (mounted.current) setPhase('ready');
    }
  };
  return h('section', {
    className: 'dim-globalSection dim-continuousSettings',
    'aria-label': '连续消息收集',
    'aria-busy': phase === 'loading' || phase === 'saving',
  },
  h('div', { className: 'dim-globalHead' },
    h('div', { className: 'dim-globalHeadTitle' },
      h('h3', null, '连续消息收集'),
      h('div', { className: 'dim-globalTtlHelp' },
        h('button', {
          type: 'button',
          className: 'dim-channelHelpButton dim-globalTtlHelpButton',
          'aria-label': '查看连续消息收集说明',
          'aria-describedby': `${id}-help`,
        }, h('span', { 'aria-hidden': 'true' }, '?')),
        h('div', {
          id: `${id}-help`,
          className: 'dim-globalTtlTooltip dim-imageSettingsTooltip',
          role: 'tooltip',
        }, '企业微信私聊的 ready/go 收集：先发 ready 开始收集，再逐条发送文字、图片、文件，最后发 go 合并成一次输入。上限按单批累计，超出的那条消息不会被收录；修改后对下一次 ready 生效。是否新建会话由下方开关控制。')))),
  h('form', { onSubmit: save },
    h('div', { className: 'dim-continuousSettingsFields' },
      ...FIELDS.map(([key, label]) => h('div', { className: 'dim-continuousSettingsField', key },
        h('label', { htmlFor: `${id}-${key}` }, label),
        h('input', {
          id: `${id}-${key}`,
          className: 'dim-globalTtlInput',
          type: 'number',
          min: 1,
          max: CONTINUOUS_INPUT_LIMIT_MAX[key],
          step: 1,
          value: values[key],
          disabled: phase !== 'ready',
          onChange: (event) => {
            setValues((current) => ({ ...current, [key]: event.target.value }));
            setSaved(false);
            setError(null);
          },
        })))),
    h('p', { className: 'dim-globalInline dim-continuousSettingsHint' }, rangeHint()),
    h('label', { className: 'dim-continuousSettingsToggle', htmlFor: `${id}-newSession` },
      h('input', {
        id: `${id}-newSession`,
        type: 'checkbox',
        checked: values.newSessionOnReady,
        disabled: phase !== 'ready',
        onChange: (event) => {
          setValues((current) => ({ ...current, newSessionOnReady: event.target.checked }));
          setSaved(false);
          setError(null);
        },
      }),
      h('span', null, 'ready 时开启新会话（等效 /new）')),
    h('p', { className: 'dim-globalInline dim-continuousSettingsHelp' }, '关闭后本批内容提交到当前会话，可在会话中间连续补充消息。'),
    h('div', { className: 'dim-continuousSettingsActions' },
      h('button', {
        type: 'submit',
        className: 'dim-deliveryButton dim-globalSaveButton',
        'data-kind': 'primary',
        disabled: phase !== 'ready',
      }, phase === 'saving' ? '保存中…' : '保存连续消息设置'),
      phase === 'error' ? h('button', {
        type: 'button',
        className: 'dim-deliveryButton dim-globalSaveButton',
        onClick: () => void load(),
      }, '重试') : null)),
  error ? h('p', { className: 'dim-globalInline dim-continuousSettingsFeedback', 'data-tone': 'error', role: 'alert' }, error) : null,
  saved ? h('p', { className: 'dim-globalInline dim-continuousSettingsFeedback', role: 'status' }, '已保存') : null,
  phase === 'loading' ? h('p', { className: 'dim-globalInline dim-continuousSettingsFeedback', role: 'status' }, '正在读取连续消息设置…') : null);
}
