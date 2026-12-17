/* Анимации кнопок: блик при наведении, редкий «проблеск» и пульсирующее кольцо на главных кнопках,
   волна при нажатии. Подключается вместе со звуком (одним скриптом) в обе страницы. */
(function () {
  'use strict';
  var st = document.createElement('style');
  st.textContent =
    '.btn,.b,.pet,.sym{position:relative;overflow:hidden;isolation:isolate}.more,.snd,.mx{overflow:hidden}' +
    /* блик: диагональная полоса пробегает по кнопке */
    '.btn:after,.b:after,.pet:after{content:"";position:absolute;top:0;left:-70%;width:45%;height:100%;pointer-events:none;z-index:1;' +
      'background:linear-gradient(100deg,transparent,#ffffffcc 50%,transparent);transform:skewX(-20deg);transition:left .7s cubic-bezier(.2,.7,.2,1)}' +
    '@media (hover:hover) and (pointer:fine){.btn:hover:after,.b:hover:after,.pet:hover:after{left:130%;animation:none}}.btn:focus-visible:after,.b:focus-visible:after{left:130%;animation:none}' +
    '.b[disabled]:after{display:none}' +
    /* главные кнопки: проблеск раз в несколько секунд + мягкое пульсирующее кольцо */
    '.btn:not(.ghost):after,.b:not(.ghost):not([disabled]):after{animation:bfxSweep 5s ease-in-out 1.2s infinite}' +
    '@keyframes bfxSweep{0%{left:-70%}22%,100%{left:130%}}' +
    '#yes,#start,#open,#msend,#gateBtn{animation:bfxRing 2.6s ease-out infinite}' +
    '@media (hover:hover) and (pointer:fine){#yes:hover,#start:hover,#open:hover,#msend:hover,#gateBtn:hover{animation:none}}#yes:focus-visible,#start:focus-visible,#open:focus-visible,#msend:focus-visible,#gateBtn:focus-visible{animation:none}' +
    '@keyframes bfxRing{0%{box-shadow:0 4px 18px #3f464f33,0 0 0 0 #8a929b99}70%,100%{box-shadow:0 4px 18px #3f464f33,0 0 0 16px #8a929b00}}' +
    /* волна от места нажатия */
    '.btn>.rip,.b>.rip,.rip{position:absolute!important;border-radius:50%;background:currentColor;opacity:.28;transform:scale(0);pointer-events:none;z-index:0;animation:bfxRip .65s ease-out forwards}' +
    '@keyframes bfxRip{to{transform:scale(1);opacity:0}}' +
    '.btn>*:not(.rip),.b>*:not(.rip){position:relative;z-index:2}' +
    '@media (prefers-reduced-motion:reduce){.btn,.b,.btn:after,.b:after,#yes,#start,#open,#msend,#gateBtn{animation:none!important}.rip{display:none}}';
  document.head.appendChild(st);
  document.addEventListener('pointerdown', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('.btn,.b,.pet,.sym,.more,.snd,.mx') : null;
    if (!el || el.disabled) return;
    var r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2, sp = document.createElement('span');
    sp.className = 'rip';
    sp.style.cssText = 'width:' + d + 'px;height:' + d + 'px;left:' + (e.clientX - r.left - d / 2) + 'px;top:' + (e.clientY - r.top - d / 2) + 'px';
    el.appendChild(sp); setTimeout(function () { if (sp.parentNode) sp.parentNode.removeChild(sp); }, 700);
  }, true);
})();
