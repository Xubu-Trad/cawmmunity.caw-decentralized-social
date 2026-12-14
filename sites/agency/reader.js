'use strict';
// Only a known fragment selects a question. This reader has no submission path.
const topics = Array.from(document.querySelectorAll('article'));
const menu = document.querySelector('#choose select');
const index = document.querySelectorAll('#index a');
const selectTopic = (moveFocus) => {
  const topic = topics.find(article => article.id === location.hash.slice(1)) || topics[4];
  menu.value = topic.id;
  for (const [i, article] of topics.entries()) {
    article.hidden = article !== topic;
    if (article === topic) index[i].setAttribute('aria-current', 'page');
    else index[i].removeAttribute('aria-current');
  }
  if (moveFocus) {
    topic.focus({preventScroll:true});
    document.querySelector('main').scrollIntoView();
  }
};
document.querySelector('#choose').hidden = false;
menu.addEventListener('change', () => { location.hash = menu.value; });
window.addEventListener('hashchange', () => selectTopic(true));
selectTopic(false);

for (const el of document.querySelectorAll('.compare')) {
  const select = el.querySelector('select');
  const update = () => {
    if (el.hasAttribute('data-mint')) {
      el.querySelector('[data-amount]').textContent = select.value;
    } else {
      for (const amount of el.querySelectorAll('[data-rate]')) {
        const total = Number(select.value) * Number(amount.dataset.rate);
        amount.textContent = total.toLocaleString('en-US');
      }
    }
  };
  select.addEventListener('change', update);
  update();
  el.querySelector('[data-static]').hidden = true;
  el.querySelector('label').hidden = false;
}
