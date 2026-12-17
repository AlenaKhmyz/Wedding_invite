/* Эмодзи не должны менять высоту строки: оборачиваем их в <i class="emo"> (line-height:0), в том числе в тексте, который появляется позже. */
(function () {
  'use strict';
  if (!document.body || !window.MutationObserver) return;
  try { new RegExp('\\p{Extended_Pictographic}', 'u'); } catch (e) { return; }
  var st = document.createElement('style');
  st.textContent = '.emo{font-style:normal;line-height:0;display:inline-block;vertical-align:baseline}';
  document.head.appendChild(st);
  var RE = /(?:\p{Extended_Pictographic}\uFE0F?)(?:\u200D\p{Extended_Pictographic}\uFE0F?|\p{Emoji_Modifier})*/gu;
  var SKIP = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, TITLE: 1, NOSCRIPT: 1, IFRAME: 1, SVG: 1, BUTTON: 0 };
  var TEXTSYM = /^[♥♡✓✔✕✖►◄▲▼←↑→↓]\uFE0F?$/;
  function bad(n) {
    for (var p = n.parentNode; p && p !== document.body; p = p.parentNode) {
      if (SKIP[(p.nodeName || '').toUpperCase()] || (p.classList && (p.classList.contains('emo') || p.classList.contains('lv')))) return true;
    }
    return false;
  }
  function wrap(t) {
    var s = t.nodeValue; if (!s || !RE.test(s)) { RE.lastIndex = 0; return; }
    RE.lastIndex = 0;
    if (bad(t)) return;
    var frag = document.createDocumentFragment(), last = 0, m, any = false;
    while ((m = RE.exec(s))) {
      if (TEXTSYM.test(m[0])) continue;
      any = true;
      if (m.index > last) frag.appendChild(document.createTextNode(s.slice(last, m.index).replace(/[ \t]+$/, '\u00A0')));   /* пробел перед эмодзи — неразрывный: смайлик не уезжает на другую строку */
      var i = document.createElement('i'); i.className = 'emo'; i.textContent = m[0]; frag.appendChild(i);
      last = m.index + m[0].length;
    }
    RE.lastIndex = 0;
    if (!any) return;
    if (last < s.length) frag.appendChild(document.createTextNode(s.slice(last).replace(/^[ \t]+/, '\u00A0')));
    t.parentNode.replaceChild(frag, t);
  }
  function scan(root) {
    if (root.nodeType === 3) { wrap(root); return; }
    if (root.nodeType !== 1) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), list = [], n;
    while ((n = w.nextNode())) list.push(n);
    list.forEach(wrap);
  }
  var queue = [], raf = 0;
  function flush() { raf = 0; var q = queue; queue = []; q.forEach(function (n) { if (n.isConnected !== false) scan(n); }); }
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      if (m.type === 'characterData') queue.push(m.target);
      else m.addedNodes.forEach(function (n) { queue.push(n); });
    });
    if (queue.length && !raf) raf = requestAnimationFrame(flush);
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  scan(document.body);
})();
