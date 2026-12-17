#!/usr/bin/env python3
"""Готовит «живую» сцену вальса (слои жениха, невесты и четырёх рук; анимацию считает JS в шаблоне) и вставляет её в
templates/4-baroque-dance.html между маркерами <!--WALTZ:START--> и <!--WALTZ:END-->.
Запуск: python3 extras/gen_waltz.py   (потом python3 build.py)"""
import math, re
from pathlib import Path

TPL = Path(__file__).parent.parent / "templates" / "4-baroque-dance.html"
N, PERIOD = 36, 2.4          # кадров на оборот и длительность оборота (2 такта вальса при 150 bpm)
s = TPL.read_text(encoding="utf-8")
if "<!--WALTZ:START-->" in s:  # вырезаем старые кадры и CSS, чтобы брать исходных персонажей без них
    s = re.sub(r"<!--WALTZ:START-->.*?<!--WALTZ:END-->\n?", "", s, flags=re.S)
    s = re.sub(r"/\*WALTZ-CSS-START\*/.*?/\*WALTZ-CSS-END\*/\n?", "", s, flags=re.S)
    s = s.replace('      </g>\n      </g>\n    </svg>', '      </g></g>\n    </svg>')

def block(a, b):
    i, j = s.index(a), s.index(b)
    return [l.strip() for l in s[i:j].split("\n")[1:] if l.strip()]

g = block("<!-- ЖЕНИХ (Павел) -->", "<!-- ЮБКА (Алёна) -->")
g = [l for l in g if not (l.startswith('<g class="gbody">') or l == "</g>" or "class=\"legL\"" in l or "class=\"legR\"" in l
                          or l.startswith('<path d="M70 364h28') or l.startswith('<path d="M112 364h28')
                          or l.startswith('<path d="M78 142Q52') or l.startswith('<path d="M122 142Q144') or 'cx="149" cy="80"' in l)]
g_top = "\n".join(g).replace('<g class="quiff">', "<g>")

sk = block("<!-- ЮБКА (Алёна) -->", "<!-- ТЕЛО НЕВЕСТЫ -->")
skirt = "\n".join(sk[1:-1])                      # внутри <g class="skirt"> … </g>
bb = block("<!-- ТЕЛО НЕВЕСТЫ -->", "<!-- соединённые руки")
hair = bb[0].replace('<g class="hair">', "<g>")
body = [l for l in bb[2:-1] if not (l.startswith('<path d="M174 154Q158') or l.startswith('<path d="M214 158Q238') or 'cx="150" cy="70" r="5.400"' in l)]
b_body = "\n".join(body)

defs = (f'<g id="wGt">{g_top}</g><g id="wBh">{hair}</g><g id="wBs">{skirt}</g><g id="wBb">{b_body}</g>')

legL = ('<path d="M92 214L88 296L84 364" fill="none" stroke="#2a303a" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>'
        '<path d="M70 364h28l6 8H68z" fill="#0c0e12"/><path d="M76 367h16" stroke="#aeb5bc" stroke-width="1.2"/>')
legR = ('<path d="M110 214L116 296L124 364" fill="none" stroke="#2a303a" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/>'
        '<path d="M112 364h28l-2 8h-30z" fill="#0c0e12"/><path d="M118 367h16" stroke="#aeb5bc" stroke-width="1.2"/>')
sleeve = '<path fill="none" style="stroke:#2a303a" stroke-linecap="round"/><circle fill="#fff"/><circle class="skin"/>'
skin_arm = '<path fill="none" style="stroke:var(--skin)" stroke-linecap="round"/><circle class="skin"/>'
# Живая сцена: одни и те же элементы, их позиции каждый кадр пересчитывает JS (в шаблоне: wz.frame)
N = PERIOD = 0
frames = []
snippet = ("<!--WALTZ:START-->\n" + f"<defs>{defs}</defs>\n"
           '<g id="wz">'
           f'<g id="wgO">{sleeve}</g>'
           f'<g id="wG"><g id="wGl">{legL}</g><g id="wGr">{legR}</g><use href="#wGt"/></g>'
           f'<g id="wgI">{sleeve}</g>'
           '<g id="wB"><use id="wBhU" href="#wBh"/><use id="wBsG" href="#wBs" opacity=".32"/><use id="wBsU" href="#wBs"/><use href="#wBb"/></g>'
           f'<g id="wbO">{skin_arm}</g><g id="wbI">{skin_arm}</g>'
           "</g>\n<!--WALTZ-END-PLACEHOLDER-->\n").replace("<!--WALTZ-END-PLACEHOLDER-->", "<!--WALTZ:END-->")
css = ("/*WALTZ-CSS-START*/#wz{opacity:0;visibility:hidden;transition:opacity .35s,visibility 0s .35s}.waltz #wz{opacity:1;visibility:visible;transition:opacity .35s}"
       ".couple{transition:opacity .35s}.waltz .couple{opacity:0}/*WALTZ-CSS-END*/")

# вставка: SVG-часть — перед закрытием группы пары, CSS — в <head> перед </style> основного блока
end = '      </g></g>\n    </svg>'
assert s.count(end) == 1, "не найден конец сцены"
s = s.replace(end, '      </g>\n' + snippet + '      </g>\n    </svg>')
anchor = ".waltz .chand{animation-duration:2.3s}\n"
assert s.count(anchor) == 1, "не найден якорь для CSS"
s = s.replace(anchor, anchor + css + "\n")
TPL.write_text(s, encoding="utf-8")
print("сцена вальса вставлена, размер блока:", len(snippet) // 1024, "КБ")
