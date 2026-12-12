/* ══════════════════════════════════════════════════════════════
   INTERRUPTOR DE ANIMACIONES
   ──────────────────────────────────────────────────────────────
   Las reglas del CSS que esconden contenido para animarlo después
   dependen de la clase .anim, y esa clase la enciende este bloque
   SOLO si el navegador tiene lo necesario. Si algo falla —un error
   de JavaScript, un navegador que no conoce IntersectionObserver,
   una extensión que bloquea scripts— la clase no se enciende o se
   apaga, y la página se ve completa y quieta.

   Esto nació de un caso real: las fotos se veían en Safari pero no
   en Chrome. Con este interruptor, cualquiera que sea la causa,
   lo peor que puede pasar es perder una animación.
   ══════════════════════════════════════════════════════════════ */
(function(){
  var raiz = document.documentElement;
  var puede = ('IntersectionObserver' in window)
           && ('classList' in raiz)
           && (typeof requestAnimationFrame === 'function')
           && (typeof CSS === 'undefined' || !CSS.supports || CSS.supports('clip-path','inset(0 0 0 0)'));

  if (puede) raiz.className += ' anim';

  var vigilar;   // se define unas líneas más abajo

  /* Ante un error de JavaScript no se apagan las animaciones de golpe: eso
     hacía que cualquier fallo ajeno (una extensión, un recurso externo)
     dejara la página entera revelada y sin animar. Basta con pedirle al
     vigilante que muestre lo que esté en pantalla; si el error impidió que
     los observadores se instalaran, el vigilante los sustituye y las
     animaciones siguen ocurriendo al bajar. */
  window.addEventListener('error', function(){ vigilar(); });

  /* ── Vigilante de respaldo ──
     Antes había un temporizador que a los pocos segundos mostraba TODO lo
     que siguiera escondido. Eso arruinaba las animaciones: si tardabas más
     de tres segundos en bajar, el resto de la página ya estaba revelada y
     no se animaba nada.

     El respaldo correcto no es un reloj, es la misma regla que usa el
     observador: mostrar lo que está en pantalla. Este vigilante hace a mano
     lo que debería hacer IntersectionObserver, así que si el observador
     falla (o el navegador lo implementa raro) las animaciones siguen
     ocurriendo en su momento, no todas de golpe. */
  var SELECTOR = '.rv:not(.in), .foto-rv:not(.in), [data-escalon]:not(.in), .pal:not(.in), .ml-mapa:not(.llena)';
  var revisando = false;

  function mostrarLoVisible(){
    revisando = false;
    var faltan = document.querySelectorAll(SELECTOR);
    if (!faltan.length) return;
    var alto = window.innerHeight || document.documentElement.clientHeight;
    Array.prototype.forEach.call(faltan, function(el){
      var caja = el.getBoundingClientRect();
      if (caja.top < alto * 0.92 && caja.bottom > 0) {
        el.classList.add('in');
        if (el.classList.contains('ml-mapa')) el.classList.add('llena');
      }
    });
  }

  vigilar = function(){
    if (revisando) return;
    revisando = true;
    requestAnimationFrame(mostrarLoVisible);
  };

  window.addEventListener('scroll', vigilar, {passive:true});
  window.addEventListener('resize', vigilar, {passive:true});
  window.addEventListener('load', vigilar);
  setTimeout(vigilar, 1200);   // por si la primera pantalla no se animó sola
})();

(function(){
  'use strict';

  // ── Nav con sombra al hacer scroll ──
  var nav = document.getElementById('nav');
  function onScroll(){
    if (window.scrollY > 12) nav.classList.add('scrolled');
    else nav.classList.remove('scrolled');
  }
  window.addEventListener('scroll', onScroll, {passive:true});
  onScroll();

  // ── Scroll reveal ──
  var io = null;
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
  }
  function observar(){
    var els = document.querySelectorAll('.rv:not(.in), .step:not(.in)');
    if (!io) { Array.prototype.forEach.call(els, function(el){ el.classList.add('in'); }); return; }
    Array.prototype.forEach.call(els, function(el){ io.observe(el); });
  }
  window.observarReveal = observar;
  observar();
  document.addEventListener('DOMContentLoaded', observar);

  // ── Contadores animados ──
  var contadores = document.querySelectorAll('[data-count]');
  if ('IntersectionObserver' in window) {
    var ioNum = new IntersectionObserver(function(entries){
      entries.forEach(function(e){
        if (!e.isIntersecting) return;
        var el = e.target;
        ioNum.unobserve(el);
        var meta = parseInt(el.getAttribute('data-count'), 10) || 0;
        var pre = el.getAttribute('data-prefix') || '';
        var suf = el.getAttribute('data-suffix') || '';
        var dur = 1500, ini = performance.now();
        function paso(t){
          var p = Math.min((t - ini) / dur, 1);
          var eased = 1 - Math.pow(1 - p, 3);
          el.textContent = pre + Math.round(meta * eased) + suf;
          if (p < 1) requestAnimationFrame(paso);
        }
        requestAnimationFrame(paso);
      });
    }, { threshold: 0.4 });
    Array.prototype.forEach.call(contadores, function(el){ ioNum.observe(el); });
  } else {
    Array.prototype.forEach.call(contadores, function(el){
      el.textContent = (el.getAttribute('data-prefix')||'') + el.getAttribute('data-count') + (el.getAttribute('data-suffix')||'');
    });
  }

  // ── Parallax sutil en los orbes del hero ──
  var orbes = document.querySelectorAll('.orb');
  if (false && orbes.length && window.matchMedia('(min-width:769px)').matches
      && !window.matchMedia('(prefers-reduced-motion:reduce)').matches) {
    var ticking = false;
    window.addEventListener('scroll', function(){
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function(){
        var y = window.scrollY;
        if (y < 900) {
          orbes[0].style.transform = 'translateY(' + (y * 0.14) + 'px)';
          if (orbes[1]) orbes[1].style.transform = 'translateY(' + (y * -0.09) + 'px)';
        }
        ticking = false;
      });
    }, {passive:true});
  }
})();

// ── Menú móvil ──
function menuMovil(){
  document.getElementById('mobMenu').classList.toggle('on');
  document.getElementById('burger').classList.toggle('on');
}
function cerrarMenu(){
  document.getElementById('mobMenu').classList.remove('on');
  document.getElementById('burger').classList.remove('on');
  var gs = document.querySelectorAll('.mob-group.open');
  Array.prototype.forEach.call(gs, function(g){
    g.classList.remove('open');
    g.querySelector('.mob-sub').style.maxHeight = null;
  });
}
function grupoMovil(btn){
  var g = btn.parentElement, sub = btn.nextElementSibling;
  var abierto = g.classList.contains('open');
  var todos = document.querySelectorAll('.mob-group');
  Array.prototype.forEach.call(todos, function(x){
    x.classList.remove('open');
    x.querySelector('.mob-sub').style.maxHeight = null;
  });
  if (!abierto){ g.classList.add('open'); sub.style.maxHeight = sub.scrollHeight + 'px'; }
}

// ── Desplegables de escritorio ──
function abrirDD(btn){
  var item = btn.parentElement;
  var abierto = item.classList.contains('open');
  cerrarDD();
  if (!abierto) item.classList.add('open');
}
function cerrarDD(){
  var items = document.querySelectorAll('.nav-item.open');
  Array.prototype.forEach.call(items, function(i){ i.classList.remove('open'); });
}
document.addEventListener('click', function(e){
  if (!e.target.closest('[data-dd]')) cerrarDD();
});
document.addEventListener('keydown', function(e){
  if (e.key === 'Escape'){ cerrarDD(); cerrarMenu(); }
});

// ══════════════════════════════════════════════════════════
// ELECTI INSTITUCIONES · envío del formulario B2B
// PENDIENTE DE INTEGRACIÓN: hoy sólo valida y compone un correo.
// Ver la nota "INTEGRACIÓN PENDIENTE" en la documentación de entrega.
// Para revertir: eliminar esta función y la página #pg-instituciones.
// ══════════════════════════════════════════════════════════
function enviarInstituciones(ev){
  ev.preventDefault();
  var f = ev.target;
  var aviso = document.getElementById('inst-aviso');
  var d = {};
  ['nombre','cargo','institucion','ciudad','telefono','correo','cantidad','modalidad','mensaje']
    .forEach(function(k){ d[k] = (f.elements[k] && f.elements[k].value || '').trim(); });

  if (!d.nombre || !d.cargo || !d.institucion || !d.ciudad || !d.telefono ||
      !d.correo || !d.cantidad || !d.modalidad){
    aviso.className = 'inst-aviso-envio err';
    aviso.textContent = 'Falta completar algún campo obligatorio.';
    return false;
  }

  var cuerpo = [
    'Solicitud de vinculación institucional — ELECTI Instituciones', '',
    'Nombre: ' + d.nombre,
    'Cargo: ' + d.cargo,
    'Institución: ' + d.institucion,
    'Ciudad: ' + d.ciudad,
    'Correo: ' + d.correo,
    'Teléfono: ' + d.telefono,
    'Estudiantes interesados: ' + d.cantidad,
    'Modalidad de interés: ' + d.modalidad, '',
    'Mensaje:', (d.mensaje || '—')
  ].join('\n');

  window.location.href = 'mailto:electi@unionestudiantil.org'
    + '?subject=' + encodeURIComponent('Solicitud institucional · ' + d.institucion)
    + '&body=' + encodeURIComponent(cuerpo);

  aviso.className = 'inst-aviso-envio ok';
  aviso.textContent = 'Se abrirá su cliente de correo con la solicitud lista para enviar. '
    + 'Si no se abre, escríbanos a electi@unionestudiantil.org.';
  return false;
}

// ── Selector de sede: retirado ──
// La portada tenía pestañas para elegir entre cuatro ciudades. Al pasar a
// dos modalidades ese bloque salió del HTML, así que su código también.
// Si se reactivan las sedes por ciudad, está en el historial de git.

// ── Acordeón FAQ ──
function toggleFaq(btn){
  var item = btn.parentElement;
  var panel = btn.nextElementSibling;
  var abierto = item.classList.contains('on');
  var todos = document.querySelectorAll('.fq');
  Array.prototype.forEach.call(todos, function(f){
    f.classList.remove('on');
    f.querySelector('.fq-a').style.maxHeight = null;
    f.querySelector('.fq-q').setAttribute('aria-expanded', 'false');
  });
  if (!abierto) {
    item.classList.add('on');
    panel.style.maxHeight = panel.scrollHeight + 'px';
    btn.setAttribute('aria-expanded', 'true');
  }
}

/* ══════════════════════════════════════════════════════════════
   CAPA DE MOVIMIENTO
   Barra de progreso, llenado del mapa de semanas, revelado de
   fotos con cortina y acercamiento lento de la franja del hero.
   Todo se apaga solo si el sistema pide menos animación.
   ══════════════════════════════════════════════════════════════ */
(function(){
  try {
  var quieto = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var movil  = window.matchMedia('(max-width:768px)').matches;
  var hayIO  = 'IntersectionObserver' in window;

  /* ── Barra de progreso de lectura ── */
  if (!quieto) {
    var barra = document.createElement('div');
    barra.className = 'progreso';
    document.body.appendChild(barra);
    var pendiente = false;
    function pintarProgreso(){
      var alto = document.documentElement.scrollHeight - window.innerHeight;
      var p = alto > 0 ? Math.min(window.scrollY / alto, 1) : 0;
      barra.style.transform = 'scaleX(' + p + ')';
      pendiente = false;
    }
    window.addEventListener('scroll', function(){
      if (pendiente) return;
      pendiente = true;
      requestAnimationFrame(pintarProgreso);
    }, {passive:true});
    window.addEventListener('resize', pintarProgreso, {passive:true});
    pintarProgreso();
  }

  /* ── El mapa de 24 semanas se llena en orden ── */
  var mapas = document.querySelectorAll('.ml-mapa');
  Array.prototype.forEach.call(mapas, function(mapa){
    var celdas = mapa.querySelectorAll('.ml-c');
    Array.prototype.forEach.call(celdas, function(c, i){
      c.style.setProperty('--i', i);
    });
    var bandas = mapa.parentNode.querySelectorAll('.ml-banda');
    Array.prototype.forEach.call(bandas, function(b, i){
      b.style.setProperty('--i', i);
    });
    if (quieto || !hayIO) { mapa.classList.add('llena'); return; }
    var ioMapa = new IntersectionObserver(function(entradas){
      entradas.forEach(function(e){
        if (!e.isIntersecting) return;
        mapa.classList.add('llena');
        ioMapa.unobserve(mapa);
      });
    }, {threshold:0.25});
    ioMapa.observe(mapa);
  });

  /* ── Fotos con revelado de cortina ── */
  var fotos = document.querySelectorAll(
    '.gen-franja, .sol-foto, .ml-tira, .fs-img, .qt-fotos figure, .ml-foto, .tira'
  );
  if (fotos.length) {
    Array.prototype.forEach.call(fotos, function(f){ f.classList.add('foto-rv'); });
    if (quieto || !hayIO) {
      Array.prototype.forEach.call(fotos, function(f){ f.classList.add('in'); });
    } else {
      var ioFoto = new IntersectionObserver(function(entradas){
        entradas.forEach(function(e){
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          ioFoto.unobserve(e.target);
        });
      }, {threshold:0.12, rootMargin:'0px 0px -8% 0px'});
      // Todas pasan por el observador. Lo que ya esté en pantalla lo revela
      // él mismo al instalarse, y el vigilante de respaldo lo cubre si no.
      Array.prototype.forEach.call(fotos, function(f){ ioFoto.observe(f); });
    }
  }

  /* ── El antetítulo dibuja su línea al entrar ── */
  var antetitulos = document.querySelectorAll('.eyebrow');
  if (antetitulos.length && hayIO && !quieto) {
    var ioEye = new IntersectionObserver(function(entradas){
      entradas.forEach(function(e){
        if (!e.isIntersecting) return;
        e.target.classList.add('in');
        ioEye.unobserve(e.target);
      });
    }, {threshold:0.6});
    Array.prototype.forEach.call(antetitulos, function(el){ ioEye.observe(el); });
  } else {
    Array.prototype.forEach.call(antetitulos, function(el){ el.classList.add('in'); });
  }

  /* ── La franja del hero se acerca despacio mientras se baja ── */
  var franja = document.querySelector('.gen-franja img');
  if (false && franja && !quieto && !movil) {
    var tickF = false;
    window.addEventListener('scroll', function(){
      if (tickF) return;
      tickF = true;
      requestAnimationFrame(function(){
        var caja = franja.parentNode.getBoundingClientRect();
        if (caja.bottom > 0 && caja.top < window.innerHeight) {
          var avance = 1 - (caja.top + caja.height) / (window.innerHeight + caja.height);
          franja.style.transform = 'scale(' + (1.04 + avance * 0.05).toFixed(4) + ')';
        }
        tickF = false;
      });
    }, {passive:true});
  }
  } catch (e) {
    /* Si esta capa falla, se pierde su animación y nada más:
       el resto del archivo sigue corriendo y el contenido queda visible. */
  }
})();

/* ══════════════════════════════════════════════════════════════
   CAPA DE ENTRADA · el inicio
   Parte los titulares en palabras, arma el fondo vivo del hero,
   mueve la luz con el puntero y escalona las rejillas.
   ══════════════════════════════════════════════════════════════ */
(function(){
  try {
  var quieto = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
  var movil  = window.matchMedia('(max-width:768px)').matches;
  var fino   = window.matchMedia('(hover:hover) and (pointer:fine)').matches;

  /* ── Partir un titular en palabras, respetando su marcado interno ── */
  function partirEnPalabras(raiz){
    if (raiz.getAttribute('data-partido')) return;
    raiz.setAttribute('data-partido', '1');
    var n = 0;
    (function recorrer(nodo){
      var hijos = Array.prototype.slice.call(nodo.childNodes);
      hijos.forEach(function(h){
        if (h.nodeType === 3) {                       // texto
          var partes = h.nodeValue.split(/(\s+)/);
          var frag = document.createDocumentFragment();
          partes.forEach(function(p){
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var fuera = document.createElement('span');
            fuera.className = 'pal';
            fuera.style.setProperty('--w', n++);
            var dentro = document.createElement('span');
            dentro.textContent = p;
            fuera.appendChild(dentro);
            frag.appendChild(fuera);
          });
          nodo.replaceChild(frag, h);
        } else if (h.nodeType === 1 && h.tagName !== 'BR') {
          recorrer(h);                                // entra a <span class="grad">, <b>, etc.
        }
      });
    })(raiz);
  }

  if (!quieto) {
    var titulares = document.querySelectorAll('.hero h1, .ph h1, .h-section');
    Array.prototype.forEach.call(titulares, partirEnPalabras);

    // Los que no llevan .rv necesitan su propio disparador
    if ('IntersectionObserver' in window) {
      var ioPal = new IntersectionObserver(function(es){
        es.forEach(function(e){
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          ioPal.unobserve(e.target);
        });
      }, {threshold:0.2});
      Array.prototype.forEach.call(titulares, function(t){
        if (!t.classList.contains('rv')) ioPal.observe(t);
      });
    }
  }

  /* ── Fondo vivo del hero ── */
  var hero = document.querySelector('.hero');
  if (hero && !quieto) {
    var aurora = document.createElement('div');
    aurora.className = 'aurora';
    aurora.innerHTML = '<i></i><i></i><i></i>';
    hero.insertBefore(aurora, hero.firstChild);

    var grano = document.createElement('div');
    grano.className = 'grano';
    hero.appendChild(grano);

    if (fino && !movil) {
      var luz = document.createElement('div');
      luz.className = 'hero-luz';
      hero.appendChild(luz);
      var tickL = false, mx = 50, my = 40;
      hero.addEventListener('mousemove', function(ev){
        var caja = hero.getBoundingClientRect();
        mx = ((ev.clientX - caja.left) / caja.width) * 100;
        my = ((ev.clientY - caja.top) / caja.height) * 100;
        if (tickL) return;
        tickL = true;
        requestAnimationFrame(function(){
          luz.style.setProperty('--mx', mx.toFixed(1) + '%');
          luz.style.setProperty('--my', my.toFixed(1) + '%');
          tickL = false;
        });
      }, {passive:true});
    }

    // Indicador de que hay más abajo
    if (!movil) {
      var baja = document.createElement('div');
      baja.className = 'baja';
      baja.innerHTML = 'Desliza<span></span>';
      hero.appendChild(baja);
    }

    // El contenido del hero se aleja al bajar
    if (!movil) {
      var dentro = hero.querySelector('.hero-inner');
      var tickH = false;
      window.addEventListener('scroll', function(){
        if (tickH) return;
        tickH = true;
        requestAnimationFrame(function(){
          var y = window.scrollY;
          if (y < window.innerHeight * 1.1) {
            var p = y / window.innerHeight;
            dentro.style.transform = 'translateY(' + (y * 0.16).toFixed(1) + 'px)';
            dentro.style.opacity = Math.max(0, 1 - p * 1.25).toFixed(3);
          }
          tickH = false;
        });
      }, {passive:true});
    }
  }

  /* ── El destello del botón necesita el ancho real del botón ── */
  var btnHero = document.querySelector('.hero .btn-primary');
  if (btnHero && !quieto) {
    var medir = function(){
      btnHero.style.setProperty('--ancho-btn', (btnHero.offsetWidth + 70) + 'px');
    };
    medir();
    window.addEventListener('resize', medir, {passive:true});
  }

  /* ── Escalonado automático de rejillas ── */
  var rejillas = document.querySelectorAll(
    '.fs-grid, .ml-ejes, .mh-ejes, .qt-lista, .ml-llevas, .hero-proof, .ml-cifras, .pm-fases'
  );
  if (rejillas.length && !quieto) {
    Array.prototype.forEach.call(rejillas, function(r){
      r.setAttribute('data-escalon', '1');
      Array.prototype.forEach.call(r.children, function(h, i){
        h.style.setProperty('--e', i);
      });
    });
    if ('IntersectionObserver' in window) {
      var ioRej = new IntersectionObserver(function(es){
        es.forEach(function(e){
          if (!e.isIntersecting) return;
          e.target.classList.add('in');
          ioRej.unobserve(e.target);
        });
      }, {threshold:0.15});
      Array.prototype.forEach.call(rejillas, function(r){ ioRej.observe(r); });
    } else {
      Array.prototype.forEach.call(rejillas, function(r){ r.classList.add('in'); });
    }
  }
  } catch (e) {
    /* Si esta capa falla, se pierde su animación y nada más:
       el resto del archivo sigue corriendo y el contenido queda visible. */
  }
})();

/* ══ WHATSAPP: pedir el nombre antes de abrir el chat ══
   Todo enlace a wa.me del sitio pasa por este paso: la persona escribe su
   nombre y el mensaje sale como "Hola, soy <nombre>. …".
   Si el JavaScript falla, el enlace funciona igual que antes, sin nombre.
   Para revertir: borrar este bloque y el CSS .wa-nombre. */
(function(){
  try {
  var NUMERO = '593962893857';
  var guardado = '';
  try { guardado = localStorage.getItem('electi-nombre') || ''; } catch (e) {}

  function mensajeCon(nombre, href){
    var texto = '';
    var m = href.match(/[?&]text=([^&]*)/);
    if (m) { try { texto = decodeURIComponent(m[1]); } catch (e) { texto = ''; } }
    texto = texto.replace(/^\s*hola[,!.]?\s*/i, '');
    if (!texto) texto = 'Quiero información sobre ELECTI.';
    texto = texto.charAt(0).toUpperCase() + texto.slice(1);
    return 'Hola, soy ' + nombre + '. ' + texto;
  }

  var caja = null, campo = null, aviso = null, destino = '';

  function crear(){
    caja = document.createElement('div');
    caja.className = 'wa-nombre';
    caja.setAttribute('role', 'dialog');
    caja.setAttribute('aria-modal', 'true');
    caja.setAttribute('aria-labelledby', 'wa-nombre-t');
    caja.innerHTML =
      '<div class="wa-nombre-fondo" data-cerrar></div>' +
      '<form class="wa-nombre-caja" novalidate>' +
        '<button type="button" class="wa-nombre-x" data-cerrar aria-label="Cerrar">×</button>' +
        '<span class="wa-nombre-tag">WhatsApp · ELECTI</span>' +
        '<h3 id="wa-nombre-t">Antes de escribirnos, ¿cómo te llamas?</h3>' +
        '<p>Así sabemos con quién hablamos y te respondemos mejor.</p>' +
        '<label class="wa-nombre-l" for="wa-nombre-i">Tu nombre y apellido</label>' +
        '<input id="wa-nombre-i" name="nombre" type="text" autocomplete="name" maxlength="60" placeholder="Ej. María Pérez">' +
        '<span class="wa-nombre-aviso" aria-live="polite"></span>' +
        '<button type="submit" class="wa-nombre-ok">Continuar en WhatsApp</button>' +
      '</form>';
    document.body.appendChild(caja);
    campo = caja.querySelector('input');
    aviso = caja.querySelector('.wa-nombre-aviso');
    caja.addEventListener('click', function(e){
      if (e.target.hasAttribute('data-cerrar')) cerrar();
    });
    caja.querySelector('form').addEventListener('submit', function(e){
      e.preventDefault();
      var nombre = campo.value.replace(/\s+/g, ' ').trim();
      if (nombre.length < 2) {
        aviso.textContent = 'Escribe tu nombre para continuar.';
        campo.focus();
        return;
      }
      try { localStorage.setItem('electi-nombre', nombre); } catch (err) {}
      guardado = nombre;
      var url = 'https://wa.me/' + NUMERO + '?text=' + encodeURIComponent(mensajeCon(nombre, destino));
      cerrar();
      var w = window.open(url, '_blank');
      if (w) { try { w.opener = null; } catch (err) {} } else { location.href = url; }
    });
    document.addEventListener('keydown', function(e){
      if (e.key === 'Escape' && caja.classList.contains('abierto')) cerrar();
    });
  }

  function abrir(href){
    if (!caja) crear();
    destino = href;
    campo.value = guardado;
    aviso.textContent = '';
    caja.classList.add('abierto');
    document.documentElement.classList.add('wa-nombre-on');
    setTimeout(function(){ campo.focus(); campo.select(); }, 60);
  }

  function cerrar(){
    caja.classList.remove('abierto');
    document.documentElement.classList.remove('wa-nombre-on');
  }

  document.addEventListener('click', function(e){
    var a = e.target.closest && e.target.closest('a[href*="wa.me/' + NUMERO + '"]');
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    abrir(a.getAttribute('href'));
  });
  } catch (e) {
    /* Si algo falla aquí, los enlaces de WhatsApp siguen funcionando sin el paso del nombre. */
  }
})();

/* ── Rendimiento: el fondo animado del hero se pausa cuando no se ve ── */
(function(){
  var hero = document.querySelector('.hero');
  if (!hero || !('IntersectionObserver' in window)) return;
  new IntersectionObserver(function(e){
    hero.classList.toggle('hero-pausa', !e[0].isIntersecting);
  }, {threshold:0}).observe(hero);
})();

/* ══ La generación en curso, en vivo ══
   Todo sale de la fecha: no se lee nada de ningún servidor. Para la próxima
   generación solo cambian estas líneas (inicio, pausas y proyecto). */
var GENERACION = {
  numero: 6,
  inicio: '2026-12-01',               // martes de la semana 1
  pausas: [                           // semanas sin clases (empiezan en martes)
    { desde: '2026-12-22', semanas: 2, nombre: 'Vacaciones de Navidad y Año Nuevo' },
    { desde: '2027-02-09', semanas: 1, nombre: 'Feriado de Carnaval' },
    { desde: '2027-03-23', semanas: 1, nombre: 'Semana Santa' }
  ],
  proyecto: ''                        // nombre del proyecto cuando lo elijan (semana 6)
};
var GEN_FASES = ['Explorar', 'Decidir', 'Planificar', 'Conseguir', 'Ejecutar', 'Cerrar y proyectar'];
var GEN_ENTREGABLES = ['Contrato de aprendizaje firmado y diagnóstico inicial','Ficha de las tres problemáticas que más te molestan',
  'Ruta de aprendizaje individual','Árbol de problemas y tres ideas de proyecto por equipo','Mapa de actores y evidencia de validación',
  'Proyecto elegido y justificado','Objetivos y alcance definidos','Acta de constitución aprobada','Marco lógico completo','Cronograma del proyecto',
  'Tabla de recursos con cotizaciones reales','Plan de acción y presupuesto aprobados','Identidad visual del proyecto',
  'Propuesta de auspicio y mapeo de auspiciantes','Campaña lista para publicar','Auspicios cerrados, campaña lanzada y matriz de riesgos',
  'Guion de evento y croquis','Equipo asignado y compras ejecutadas','Proyecto ejecutado','Acta de cierre operativo',
  'Liquidación y reporte al auspiciante','Informe de impacto','Informe final entregado','Portafolio y defensa ante jurado'];

function genFecha(iso) { var p = iso.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function genMas(d, dias) { var x = new Date(d); x.setDate(x.getDate() + dias); return x; }
// El calendario: 24 semanas de clase (martes a lunes) y las pausas entre ellas.
function genCalendario() {
  var semanas = [], pausas = [], d = genFecha(GENERACION.inicio), guard = 0;
  var porInicio = {};
  GENERACION.pausas.forEach(function (p) { porInicio[p.desde] = p; });
  while (semanas.length < 24 && guard++ < 80) {
    var iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    var p = porInicio[iso];
    if (p) { pausas.push({ nombre: p.nombre, desde: new Date(d), hasta: genMas(d, 7 * p.semanas), antes: semanas.length }); d = genMas(d, 7 * p.semanas); continue; }
    var n = semanas.length + 1;
    semanas.push({ n: n, fase: Math.ceil(n / 4), desde: new Date(d), hasta: genMas(d, 7), entregable: GEN_ENTREGABLES[n - 1] });
    d = genMas(d, 7);
  }
  return { semanas: semanas, pausas: pausas };
}
function genEstado(hoy) {
  var c = genCalendario(), ahora = hoy || new Date(), i, s;
  var r = { cal: c, estado: 'antes', semana: 0, hechas: 0, pct: 0, pausa: null };
  if (ahora < c.semanas[0].desde) return r;
  var ultima = c.semanas[c.semanas.length - 1];
  if (ahora >= ultima.hasta) { r.estado = 'fin'; r.semana = 24; r.hechas = 24; r.pct = 100; return r; }
  for (i = 0; i < c.semanas.length; i++) {
    s = c.semanas[i];
    if (ahora >= s.desde && ahora < s.hasta) {
      r.estado = 'curso'; r.semana = s.n; r.hechas = s.n - 1;
      r.pct = Math.round(((s.n - 1) + (ahora - s.desde) / (s.hasta - s.desde)) / 24 * 100);
      return r;
    }
  }
  for (i = 0; i < c.pausas.length; i++) {
    var p = c.pausas[i];
    if (ahora >= p.desde && ahora < p.hasta) { r.estado = 'pausa'; r.pausa = p; r.semana = p.antes; r.hechas = p.antes; r.pct = Math.round(p.antes / 24 * 100); return r; }
  }
  return r;
}

/* Lo que se le cuenta a quien visita: qué está viviendo la generación, en
   palabras de afuera, no de la malla. */
var GEN_VIAJE = [
  { f: 'Explorar', t: 'Mirar su ciudad con otros ojos', ahora: 'Están saliendo a descubrir los problemas reales de su ciudad.',
    d: 'Identifican los problemas que más les molestan, los ordenan y llegan con tres ideas de proyecto.', foto: 'taller-ideacion-sm.jpg' },
  { f: 'Decidir', t: 'Elegir una sola idea', ahora: 'Están eligiendo el proyecto que van a hacer realidad.',
    d: 'Validan las ideas con datos y con la gente a la que quieren ayudar, y se quedan con una.', foto: 'equipo-mesa-sm.jpg' },
  { f: 'Planificar', t: 'Convertir la idea en un plan', ahora: 'Están convirtiendo su idea en un plan con presupuesto real.',
    d: 'Objetivos, cronograma y un presupuesto con cotizaciones de verdad. Nada queda en el aire.', foto: 'pizarra-equipo-sm.jpg' },
  { f: 'Conseguir', t: 'Salir a buscar apoyo', ahora: 'Están consiguiendo auspiciantes y lanzando su campaña.',
    d: 'Diseñan la identidad del proyecto, negocian con auspiciantes y salen a contarlo.', foto: 'pitch-proyector-sm.jpg' },
  { f: 'Ejecutar', t: 'Hacerlo realidad', ahora: 'Están ejecutando su proyecto, en la calle y con su gente.',
    d: 'El proyecto sale del papel: logística, equipo en terreno y docentes acompañando.', foto: 'salida-terreno-sm.jpg' },
  { f: 'Cerrar y proyectar', t: 'Rendir cuentas y graduarse', ahora: 'Están midiendo su impacto y preparando su defensa ante un jurado.',
    d: 'Miden lo que lograron, rinden cuentas al auspiciante y defienden su trabajo ante un jurado. Después, la graduación.', foto: 'graduacion-birretes-2-sm.jpg' }
];
var GEN_MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
function genDia(d) { return d.getDate() + ' de ' + GEN_MESES[d.getMonth()]; }
function genMesCorto(d) { return GEN_MESES[d.getMonth()].slice(0, 3); }
function genFrase(e) {
  if (e.estado === 'antes') return 'La 6.ª generación empieza el ' + genDia(e.cal.semanas[0].desde) + '.';
  if (e.estado === 'fin') return 'Lo lograron: la 6.ª generación completó su viaje.';
  if (e.estado === 'pausa') return 'De vacaciones por ' + e.pausa.nombre.replace(/^Vacaciones de /, '').replace(/^Feriado de /, '') + '. Vuelven el ' + genDia(e.pausa.hasta) + '.';
  return GEN_VIAJE[Math.ceil(e.semana / 4) - 1].ahora;
}
function genFaseActual(e) { return e.estado === 'curso' ? Math.ceil(e.semana / 4) : e.estado === 'pausa' ? Math.ceil((e.semana + 1) / 4) : e.estado === 'fin' ? 7 : 0; }
// Barra de seis tramos: lo recorrido, dónde están y lo que falta
function genViaje(e) {
  var fa = genFaseActual(e);
  return '<div class="gx-tramos">' + GEN_VIAJE.map(function (v, i) {
    var n = i + 1, lleno = e.hechas >= n * 4 ? 100 : (n === fa ? Math.max(4, Math.round((e.pct * 24 / 100 - i * 4) / 4 * 100)) : 0);
    if (e.estado === 'fin') lleno = 100;
    return '<div class="gx-tramo' + (n < fa ? ' ok' : n === fa ? ' ahora' : '') + '">' +
      '<div class="gx-pista"><i style="width:' + Math.min(100, lleno) + '%"></i>' + (n === fa && e.estado !== 'fin' ? '<b class="gx-aqui" style="left:' + Math.min(100, lleno) + '%"><span>Están aquí</span></b>' : '') + '</div>' +
      '<div class="gx-et"><em>0' + n + '</em>' + v.f + '</div></div>';
  }).join('') + '</div>';
}
function genEstadoCorto(e) {
  if (e.estado === 'curso') return 'Semana ' + e.semana + ' de 24 · Fase ' + Math.ceil(e.semana / 4) + ', ' + GEN_FASES[Math.ceil(e.semana / 4) - 1];
  if (e.estado === 'pausa') return 'Semana ' + e.semana + ' de 24 · en pausa';
  if (e.estado === 'fin') return '24 de 24 semanas';
  return '24 semanas · 6 fases · 1 proyecto real';
}
function genAnillo(e) {
  var r = 52, c = 2 * Math.PI * r, off = c * (1 - e.pct / 100);
  return '<svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="' + r + '" class="ga-fondo"/>' +
    '<circle cx="60" cy="60" r="' + r + '" class="ga-arco" style="stroke-dasharray:' + c.toFixed(1) + ';--off:' + off.toFixed(1) + '"/></svg>' +
    '<div class="ga-tx"><b>' + e.pct + '<small>%</small></b><span>del viaje</span></div>';
}

(function () {
  try {
    var e = genEstado(), q = function (s) { return document.querySelectorAll(s); }, i;
    var fa = genFaseActual(e);
    q('[data-gen="frase"]').forEach(function (el) { el.textContent = genFrase(e); });
    q('[data-gen="estado"]').forEach(function (el) { el.textContent = genEstadoCorto(e); });
    q('[data-gen="viaje"]').forEach(function (el) { el.innerHTML = genViaje(e); });
    q('[data-gen="anillo"]').forEach(function (el) { el.innerHTML = genAnillo(e); });
    q('[data-gen="chip"]').forEach(function (el) { el.textContent = e.estado === 'curso' ? 'En vivo · semana ' + e.semana + ' de 24' : e.estado === 'pausa' ? 'En pausa · vuelven el ' + genDia(e.pausa.hasta) : e.estado === 'fin' ? 'Viaje completado' : 'Muy pronto'; });
    q('[data-gen="esta-semana"]').forEach(function (el) {
      var n = e.estado === 'curso' ? e.semana : Math.min(24, e.semana + 1);
      el.textContent = e.estado === 'fin' ? 'Defensa ante jurado y graduación.' : GEN_ENTREGABLES[n - 1] + '.';
    });
    q('[data-gen="proyecto"]').forEach(function (el) {
      var s6 = e.cal.semanas[5];
      el.textContent = GENERACION.proyecto || (e.hechas >= 6 ? 'Ya lo eligieron. Muy pronto te lo contamos.' : 'Lo eligen la semana del ' + genDia(s6.desde) + '.');
    });
    // El recorrido completo, fase por fase
    q('[data-gen="fases"]').forEach(function (el) {
      el.innerHTML = GEN_VIAJE.map(function (v, k) {
        var n = k + 1, sem = e.cal.semanas.slice(k * 4, k * 4 + 4);
        var rango = genMesCorto(sem[0].desde) === genMesCorto(sem[3].desde) ? GEN_MESES[sem[0].desde.getMonth()] : genMesCorto(sem[0].desde) + ' – ' + genMesCorto(sem[3].desde);
        var est = n < fa || e.estado === 'fin' ? 'ok' : n === fa ? 'ahora' : 'prox';
        var pausa = e.cal.pausas.filter(function (p) { return p.antes > k * 4 && p.antes < k * 4 + 4; })[0];
        return '<li class="gf ' + est + '"><div class="gf-punto" aria-hidden="true">' + (est === 'ok' ? '✓' : n) + '</div>' +
          '<article class="gf-card"><div class="gf-foto"><img src="/assets/fotos/' + v.foto + '" alt="" loading="lazy" decoding="async" width="620" height="465">' +
          '<span class="gf-estado">' + (est === 'ok' ? 'Cumplida' : est === 'ahora' ? '● Ahora' : 'Próximamente') + '</span></div>' +
          '<div class="gf-tx"><span class="gf-k">Fase ' + n + ' · ' + v.f + ' · <i>' + rango + '</i></span><h3>' + v.t + '</h3><p>' + v.d + '</p>' +
          (pausa ? '<span class="gf-pausa">Con pausa: ' + pausa.nombre + '</span>' : '') + '</div></article></li>';
      }).join('');
      var lp = el.parentNode.querySelector('.gr-linea i');
      if (lp) lp.style.setProperty('--fin', (e.estado === 'fin' ? 100 : Math.max(0, (fa - 0.5) / 6 * 100)) + '%');
    });
    // Animación al entrar en pantalla
    var anim = q('.gx-viaje, .ga, .gr');
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (es) { es.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('gen-on'); io.unobserve(x.target); } }); }, { threshold: .25 });
      for (i = 0; i < anim.length; i++) io.observe(anim[i]);
    } else for (i = 0; i < anim.length; i++) anim[i].classList.add('gen-on');
    // Mapa de 24 semanas de la portada
    var celdas = q('.ml-mapa .ml-c');
    if (celdas.length === 24 && e.estado !== 'antes') {
      for (i = 0; i < 24; i++) {
        if (i + 1 <= e.hechas) celdas[i].classList.add('ml-hecha');
        if (e.estado === 'curso' && i + 1 === e.semana) { celdas[i].classList.add('ml-hoy'); celdas[i].setAttribute('aria-current', 'step'); }
      }
    }
  } catch (err) { /* si algo falla, la página queda con su texto fijo */ }
})();
