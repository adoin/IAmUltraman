import {messages} from './i18n-catalog.js';

export const LANGUAGES = ['zh','en','ja'];
const storageKey = 'rift-language';
export const normalizeLocale = value => LANGUAGES.includes(value) ? value : 'zh';
let locale = 'zh';
try { locale = normalizeLocale(localStorage.getItem(storageKey) ?? localStorage.getItem('ultra-language')); } catch {}
export const getLocale = () => locale;

export function translate(key,language=locale) {
  return messages[key]?.[LANGUAGES.indexOf(normalizeLocale(language))] ?? key;
}
export const t = translate;

export function initLanguageUI(doc=document,onChange=()=>{}) {
  const control = doc.getElementById('language');
  function apply(value) {
    locale = normalizeLocale(value);
    control.querySelector('input[value="'+locale+'"]').checked = true;
    doc.documentElement.lang = locale==='zh'?'zh-CN':locale;
    for (const element of doc.querySelectorAll('[data-copy]')) element.textContent = t(element.dataset.copy);
    try { localStorage.setItem(storageKey,locale); } catch {}
    onChange(locale);
  }
  control.addEventListener('change',event => apply(event.target.value));
  apply(locale);
  return {apply};
}
