/* Convierte un HTML generado desde markdown en un tramo de scrollytelling.
   En el markdown solo hay comentarios HTML, invisibles en GitHub o en cualquier visor:
     <!-- scrolly: inicio -->  y  <!-- scrolly: fin -->   delimitan el tramo
     <!-- paso 5.19 -->  antes de un párrafo (o al principio de un elemento de lista) lo ata a ese paso
   Uso: <script src="scrolly.js" data-presentacion="ruta/a/presentacion/index.html" defer></script> */
(function () {
  const PRES = document.currentScript.dataset.presentacion;

  function comentarios(raiz) {
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_COMMENT);
    const r = [];
    while (w.nextNode()) r.push(w.currentNode);
    return r;
  }

  const todos = comentarios(document.body);
  const ini = todos.find(c => c.data.trim() === 'scrolly: inicio');
  const fin = todos.find(c => c.data.trim() === 'scrolly: fin');
  if (!ini || !fin || ini.parentNode !== fin.parentNode) return;

  // 1. Envolver todo lo que hay entre las dos marcas
  const sec = document.createElement('section');
  sec.className = 'scrolly';
  sec.innerHTML =
    '<div class="scrolly-escenario"><div class="scrolly-marco"><iframe title="Presentación de la conferencia" tabindex="-1"></iframe></div>' +
    '<div class="scrolly-pie"><span class="scrolly-sec"></span><b class="scrolly-paso"></b></div></div>' +
    '<div class="scrolly-velo" aria-hidden="true"></div>' +
    '<div class="scrolly-texto"></div>';
  const texto = sec.querySelector('.scrolly-texto');
  ini.parentNode.insertBefore(sec, ini);
  while (sec.nextSibling && sec.nextSibling !== fin) texto.appendChild(sec.nextSibling);

  // 2. Atar cada marca de paso a su bloque
  for (const c of comentarios(texto)) {
    const m = c.data.trim().match(/^paso\s+([\d.]+)$/);
    if (!m) continue;
    const el = c.parentNode === texto ? c.nextElementSibling : c.parentNode.closest('li, p, blockquote');
    if (el) el.dataset.paso = m[1];
    // Dentro de un párrafo o de un elemento de lista, el salto que algunos conversores dejan tras la marca
    // se vería como una línea en blanco con estilos que respetan los saltos (white-space: pre-wrap)
    const sig = c.nextSibling;
    if (c.parentNode !== texto && sig && sig.nodeType === Node.TEXT_NODE) sig.data = sig.data.replace(/^\s+/, '');
  }
  const pasos = [...texto.querySelectorAll('[data-paso]')];
  if (!pasos.length) return;

  // 3. La presentación, en un iframe que sigue al texto
  const frame = sec.querySelector('iframe');
  const marco = sec.querySelector('.scrolly-marco');
  const escenario = sec.querySelector('.scrolly-escenario');
  const secTxt = sec.querySelector('.scrolly-sec'), pasoTxt = sec.querySelector('.scrolly-paso');
  let listo = false, pendiente = pasos[0].dataset.paso, activo = null;

  // Oculta el contador y el cursor de la presentación. Se repite en cada carga y en cada salto,
  // porque algunos navegadores avisan de la carga del iframe vacío antes que de la presentación.
  function ocultarHud() {
    try {
      const d = frame.contentDocument;
      if (!d || !d.getElementById('hud') || d.getElementById('scrolly-oculta')) return;
      const st = d.createElement('style');
      st.id = 'scrolly-oculta';
      st.textContent = '#hud{display:none!important} svg#stage{cursor:default}';
      d.head.appendChild(st);
    } catch (e) { /* otro origen: se ve el contador, no pasa nada */ }
  }
  function presentacionCargada() {
    try { return !!frame.contentWindow.P; }
    catch (e) { return true; }
  }
  frame.addEventListener('load', () => {
    ocultarHud();
    if (presentacionCargada()) { listo = true; ir(pendiente); }
  });
  frame.src = PRES + '#' + pendiente;

  function ir(id) {
    pendiente = id;
    if (!listo) return;
    ocultarHud();
    try { const w = frame.contentWindow; w.location.replace(w.location.href.split('#')[0] + '#' + id); }
    catch (e) { frame.src = PRES + '#' + id; }
  }

  // 4. Bandas oscuras sobre el texto, a la altura de las de la presentación
  const movil = matchMedia('(max-width: 899px)');
  function bandas() {
    const e = escenario.getBoundingClientRect(), m = marco.getBoundingClientRect();
    const sup = Math.max(0, m.top - e.top), inf = Math.max(0, e.bottom - m.bottom);
    sec.style.setProperty('--banda-sup', sup + 'px');
    sec.style.setProperty('--banda-inf', inf + 'px');
    sec.style.setProperty('--ventana', m.height + 'px');
  }

  // 5. Qué bloque se está leyendo: el que cruza el centro de la presentación
  const titulos = [...texto.querySelectorAll('h2, h3')];
  function linea() {
    if (movil.matches) { const h = escenario.getBoundingClientRect().height; return h + (innerHeight - h) * .4; }
    const m = marco.getBoundingClientRect();
    return m.top + m.height / 2;
  }
  function actualizar() {
    const y = linea();
    let cur = pasos[0];
    for (const p of pasos) { if (p.getBoundingClientRect().top < y) cur = p; else break; }
    if (cur === activo) return;
    if (activo) activo.classList.remove('activo');
    activo = cur; cur.classList.add('activo');
    let t = null;
    for (const h of titulos) { if (h.compareDocumentPosition(cur) & Node.DOCUMENT_POSITION_FOLLOWING) t = h; }
    secTxt.textContent = t ? t.textContent : '';
    pasoTxt.textContent = 'Paso ' + cur.dataset.paso;
    ir(cur.dataset.paso);
  }
  let tic = false;
  addEventListener('scroll', () => { if (!tic) { tic = true; requestAnimationFrame(() => { tic = false; actualizar(); }); } }, { passive: true });
  new ResizeObserver(() => { bandas(); activo && activo.classList.remove('activo'); activo = null; actualizar(); }).observe(escenario);
  bandas();
  actualizar();
})();
