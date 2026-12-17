/* Занавес: CV.close(колбэк) смыкает створки, CV.open() размыкает.
   Переходы между страницами сайта (приглашение ↔ игра) идут через занавес: смыкаем → переходим → новая страница открывает створки. */
(function () {
  'use strict';
  var root = document.documentElement, seal = document.createElement('div');
  seal.className = 'cv-seal'; seal.setAttribute('aria-hidden', 'true'); seal.textContent = '♥'; document.body.appendChild(seal);
  var CV = window.CV = {
    close: function (cb) { root.classList.add('cv-closed'); setTimeout(function () { if (cb) cb(); }, 620); },
    open: function (hold) { setTimeout(function () { root.classList.remove('cv-closed'); fire(); }, hold === undefined ? 380 : hold); },
    /* выполнить действие, когда занавес полностью раскрыт (если он не закрыт — сразу) */
    whenOpen: function (cb) { if (!root.classList.contains('cv-closed')) cb(); else waiters.push(cb); }
  };
  var waiters = [];
  function fire() { var w = waiters; waiters = []; if (w.length) setTimeout(function () { w.forEach(function (f) { f(); }); }, 1050); }
  setTimeout(function () { if (waiters.length && !root.classList.contains('cv-closed')) fire(); }, 3800);   /* страховка */
  /* страница открылась «за занавесом» (мы пришли по ссылке с нашего сайта) — размыкаем, когда всё загрузилось */
  if (root.classList.contains('cv-closed')) {
    var done = false, go = function () { if (!done) { done = true; CV.open(); } };
    if (document.readyState === 'complete') setTimeout(go, 200); else window.addEventListener('load', function () { setTimeout(go, 200); });
    setTimeout(go, 2500);
  }
  /* возврат кнопкой «Назад» из кэша браузера: страница осталась с закрытым занавесом — открываем */
  window.addEventListener('pageshow', function (e) { if (e.persisted && root.classList.contains('cv-closed')) CV.open(); });
  /* переходы по внутренним ссылкам */
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button > 0 || e.metaKey || e.ctrlKey || e.shiftKey || !e.target.closest) return;
    var a = e.target.closest('a'); if (!a || a.hasAttribute('data-nocv')) return;
    var back = a.classList.contains('back'), href = a.getAttribute('href');
    if (!back && (!href || a.target === '_blank' || a.protocol !== location.protocol || a.host !== location.host || a.pathname === location.pathname)) return;
    e.preventDefault();
    try { sessionStorage.setItem('cv', '1'); } catch (x) {}
    CV.close(function () { if (back) { if (history.length > 1) history.back(); else location.href = '../'; } else location.href = a.href; });
  }, true);
})();
