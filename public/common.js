const params = new URLSearchParams(location.search);
export const sv = params.get('lang') === 'sv';
export const t = (en, swedish) => (sv ? swedish : en);
export const number = (value, fraction = 0) =>
  new Intl.NumberFormat(t('en-GB', 'sv-SE'), {
    minimumFractionDigits: fraction,
    maximumFractionDigits: fraction,
  }).format(value);
export const money = (value, fraction = 0) => number(value, fraction) + t(' SEK', ' kr');
export const id = (name) => document.getElementById(name);

export function header(brand, symbol, note) {
  document.documentElement.lang = t('en', 'sv');
  document.title = brand + ' · ' + note;
  const url = new URL(location.href);
  url.searchParams.set('lang', t('sv', 'en'));
  id('top').innerHTML = `<div class="wrap bar">
    <strong class="brand">${symbol}${brand}</strong>
    <a class="hostport" href="${t('https://hostport.net/', 'https://hostport.net/sv/')}" target="_blank" rel="noopener noreferrer">
      <img src="../hostport-mark.png" width="23" height="23" alt="">
      <span>${t('Example app by', 'Exempelapp från')} <b>hostport.net</b></span>
    </a>
    <div class="tools">
    <a id="language" lang="${t('sv', 'en')}">${t('Svenska', 'English')}</a>
    <button id="restart">${t('Reset', 'Börja om')}</button></div>
  </div>`;
  id('language').href = url.href;
}

export function announce(message) {
  id('notice').textContent = message;
}
