/* ============================================================
   HOME — "The Survey" experience engine.
   GSAP + ScrollTrigger + Lenis (vendored, loaded before this).
   Owns: preloader, smooth scroll, hero choreography, reticle
   cursor, magnetic buttons, scroll reveals, stat counters,
   the pinned Map Room traverse + lightbox, and the 01–09 rail.
   Degrades: no JS → static page; reduced motion → calm page
   with native horizontal map scroll; touch → no cursor, no pin.
   ============================================================ */
(function () {
  'use strict';

  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  var hasGsap = typeof window.gsap !== 'undefined' && typeof window.ScrollTrigger !== 'undefined';

  var doc = document;
  var body = doc.body;
  var $ = function (s, c) { return (c || doc).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); };
  var pad2 = function (n) { return String(n).padStart(2, '0'); };

  /* ---------- UTC clock (runs in every mode) ---------- */
  (function utcClock() {
    var el = $('.hx-meta-utc');
    if (!el) return;
    var tick = function () {
      var d = new Date();
      el.textContent = 'UTC ' + pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes()) + ':' + pad2(d.getUTCSeconds());
    };
    tick();
    setInterval(tick, 1000);
  })();

  /* ---------- Map Room shared pieces (all modes) ---------- */
  var maproom = $('.hx-maproom');
  var viewport = maproom && $('.hx-maproom-viewport', maproom);
  var track = maproom && $('.hx-maproom-track', maproom);
  var plates = maproom ? $$('.hx-plate:not(.hx-plate--intro):not(.hx-plate--outro)', maproom) : [];
  var counterCur = maproom && $('.hx-maproom-counter-cur', maproom);
  var progressBar = maproom && $('.hx-maproom-progress-bar', maproom);
  var typeButtons = maproom ? $$('.hx-mtype:not(.is-archive)', maproom) : [];

  function setActivePlate(idx) {
    if (!plates.length) return;
    idx = Math.max(0, Math.min(plates.length - 1, idx));
    if (counterCur) counterCur.textContent = pad2(idx + 1);
    var type = plates[idx].getAttribute('data-type');
    typeButtons.forEach(function (b) {
      b.classList.toggle('is-active', b.getAttribute('data-mtype') === type);
    });
  }

  /* Plate geometry cache — offsetLeft/offsetWidth are read once per
     layout pass instead of on every scrubbed scroll frame. */
  var plateBoxes = [];
  function measurePlates() {
    plateBoxes = plates.map(function (p) {
      return { left: p.offsetLeft, right: p.offsetLeft + p.offsetWidth };
    });
  }
  if (plates.length) {
    measurePlates();
    window.addEventListener('resize', function () {
      clearTimeout(measurePlates._t);
      measurePlates._t = setTimeout(measurePlates, 150);
    }, { passive: true });
  }

  function plateIndexAtCenter(scrollX) {
    if (!plateBoxes.length) measurePlates();
    var center = scrollX + viewport.clientWidth / 2;
    for (var i = 0; i < plateBoxes.length; i++) {
      if (center < plateBoxes[i].right + 14) return i;
    }
    return plateBoxes.length - 1;
  }

  /* Drop the lazy gate on plate images once the Map Room is near, so
     the traverse never shows half-loaded plates. */
  var platesWarmed = false;
  function warmPlates() {
    if (platesWarmed) return;
    platesWarmed = true;
    plates.forEach(function (p) {
      var img = $('.hx-plate-img', p);
      if (img) img.loading = 'eager';
    });
  }

  /* ---------- Lightbox (all modes) ---------- */
  var lightbox = $('.hx-lightbox');
  (function lightboxSetup() {
    if (!lightbox || !plates.length) return;
    var lbImg = $('.hx-lightbox-img', lightbox);
    var lbCap = $('.hx-lightbox-cap', lightbox);
    var lbClose = $('.hx-lightbox-close', lightbox);
    var lastFocus = null;

    function open(plate) {
      var img = $('.hx-plate-img', plate);
      if (!img) return;
      lastFocus = plate;
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt;
      lbCap.textContent = $$('.hx-plate-cap > *', plate).map(function (s) {
        return s.textContent.trim();
      }).join('  —  ');
      lightbox.hidden = false;
      if (window.hxLenis) window.hxLenis.stop();
      body.style.overflow = 'hidden';
      if (hasGsap && !reduced) {
        gsap.fromTo(lightbox, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power2.out' });
        gsap.fromTo($('.hx-lightbox-frame', lightbox), { scale: 0.94, y: 18 }, { scale: 1, y: 0, duration: 0.6, ease: 'power3.out' });
      }
      lbClose.focus();
    }
    function close() {
      var done = function () {
        lightbox.hidden = true;
        lightbox.style.opacity = '';
        body.style.overflow = '';
        if (window.hxLenis) window.hxLenis.start();
        if (lastFocus) lastFocus.focus({ preventScroll: true });
      };
      if (hasGsap && !reduced) {
        gsap.to(lightbox, { opacity: 0, duration: 0.3, ease: 'power2.in', onComplete: done });
      } else { done(); }
    }

    plates.forEach(function (plate) {
      plate.addEventListener('click', function () { open(plate); });
      plate.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(plate); }
      });
    });
    lbClose.addEventListener('click', close);
    lightbox.addEventListener('click', function (e) { if (e.target === lightbox) close(); });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !lightbox.hidden) close();
    });
  })();

  /* ---------- Native-scroll Map Room fallback ---------- */
  function maproomNoPin() {
    if (!maproom || !viewport) return;
    maproom.classList.add('no-pin');
    var update = function () {
      var max = viewport.scrollWidth - viewport.clientWidth;
      if (progressBar) progressBar.style.transform = 'scaleX(' + (max > 0 ? viewport.scrollLeft / max : 1) + ')';
      setActivePlate(plateIndexAtCenter(viewport.scrollLeft));
    };
    viewport.addEventListener('scroll', update, { passive: true });
    update();
    typeButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var type = btn.getAttribute('data-mtype');
        var plate = plates.filter(function (p) { return p.getAttribute('data-type') === type; })[0];
        if (!plate) return;
        viewport.scrollTo({
          left: plate.offsetLeft - (viewport.clientWidth - plate.offsetWidth) / 2,
          behavior: reduced ? 'auto' : 'smooth'
        });
      });
    });
  }

  /* ================= Reduced motion / no GSAP: calm path ================= */
  if (reduced || !hasGsap) {
    if (!hasGsap) {
      // GSAP failed to arrive — drop the JS gate so every CSS-hidden
      // initial state (reveals, splits, loader) returns to static.
      doc.documentElement.classList.remove('hx-js');
    }
    var stuckLoader = $('.hx-loader');
    if (stuckLoader) stuckLoader.classList.add('is-done');
    maproomNoPin();
    // Show final stat values immediately.
    $$('[data-hx-count]').forEach(function (el) {
      el.textContent = (el.getAttribute('data-hx-prefix') || '') + el.getAttribute('data-hx-count') + (el.getAttribute('data-hx-suffix') || '');
    });
    // Plain anchor behaviour for scroll links is fine.
    return;
  }

  /* ================= Full experience ================= */
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  /* ---------- Lenis smooth scroll ---------- */
  var lenis = new Lenis({ duration: 1.15, autoRaf: false });
  window.hxLenis = lenis;
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
  gsap.ticker.lagSmoothing(0);

  /* ---------- Split text ---------- */
  function splitWords(el) {
    var words = [];
    function processNode(node) {
      if (node.nodeType === 3) {
        var frag = doc.createDocumentFragment();
        var parts = node.nodeValue.split(/(\s+)/);
        parts.forEach(function (part) {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(doc.createTextNode(' ')); return; }
          var w = doc.createElement('span');
          w.className = 'hxw';
          var wi = doc.createElement('span');
          wi.className = 'hxwi';
          wi.textContent = part;
          w.appendChild(wi);
          frag.appendChild(w);
          words.push(wi);
        });
        node.parentNode.replaceChild(frag, node);
      } else if (node.nodeType === 1) {
        Array.prototype.slice.call(node.childNodes).forEach(processNode);
      }
    }
    Array.prototype.slice.call(el.childNodes).forEach(processNode);
    el.classList.add('hx-split-ready');
    return words;
  }

  var heroWords = [];
  var splitTargets = $$('[data-hx-split]');
  splitTargets.forEach(function (el) {
    var words = splitWords(el);
    if (el.closest('.hero')) { heroWords = words; return; }
    gsap.set(el, { opacity: 1 });
    gsap.fromTo(words,
      { yPercent: 112 },
      {
        yPercent: 0,
        duration: 1.05,
        ease: 'power4.out',
        stagger: 0.04,
        scrollTrigger: { trigger: el, start: 'top 86%', once: true }
      });
  });

  /* ---------- Hero entrance + preloader ---------- */
  var loader = $('.hx-loader');
  var revisit = false;
  try { revisit = sessionStorage.getItem('hx-seen') === '1'; } catch (e) {}

  function heroEntrance() {
    var tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
    if (heroWords.length) {
      gsap.set('.hero .hx-headline', { opacity: 1 });
      tl.fromTo(heroWords, { yPercent: 112 }, { yPercent: 0, duration: 1.2, stagger: 0.045 }, 0.05);
    }
    tl.fromTo('.hx-hero-meta', { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.9 }, 0.0)
      .fromTo('.hero .hero-body', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.9 }, 0.55)
      .fromTo('.hero .hero-buttons', { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.9 }, 0.7)
      .fromTo('.hx-hero-foot', { opacity: 0 }, { opacity: 1, duration: 1.1 }, 0.95);
    return tl;
  }

  function runLoader() {
    if (!loader) { heroEntrance(); return; }
    var pctEl = $('.hx-loader-pct', loader);
    var coordsEl = $('.hx-loader-coords', loader);
    var statusEl = $('.hx-loader-status', loader);
    var bar = $('.hx-loader-bar', loader);

    var exit = function (fast) {
      var tl = gsap.timeline({
        onComplete: function () {
          loader.classList.add('is-done');
          try { sessionStorage.setItem('hx-seen', '1'); } catch (e) {}
        }
      });
      tl.to($('.hx-loader-inner', loader), { opacity: 0, y: -16, duration: fast ? 0.25 : 0.45, ease: 'power2.in' })
        .to(loader, {
          clipPath: 'inset(0 0 100% 0)',
          duration: fast ? 0.55 : 0.85,
          ease: 'power4.inOut'
        }, fast ? 0.05 : 0.1)
        .add(heroEntrance(), fast ? 0.2 : 0.45);
    };

    gsap.set(loader, { clipPath: 'inset(0 0 0% 0)' });

    if (revisit) { exit(true); return; }

    var state = { p: 0, lat: 0, lon: 0 };
    gsap.timeline({ onComplete: function () { exit(false); } })
      .to(state, {
        p: 100, lat: 48.4284, lon: 123.3656,
        duration: 1.7,
        ease: 'power2.inOut',
        onUpdate: function () {
          pctEl.textContent = String(Math.round(state.p)).padStart(3, '0');
          coordsEl.textContent = 'N ' + state.lat.toFixed(4) + '° · W ' + state.lon.toFixed(4) + '°';
        }
      }, 0)
      .to(bar, { scaleX: 1, duration: 1.7, ease: 'power2.inOut' }, 0)
      .call(function () { statusEl.textContent = 'SURVEY GRID ESTABLISHED'; }, null, 1.7)
      .to({}, { duration: 0.35 });
  }
  runLoader();

  /* ---------- Nav: veil + hide on scroll down ---------- */
  (function navMotion() {
    var nav = $('.nav');
    if (!nav) return;
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate: function (self) {
        var y = self.scroll();
        nav.classList.toggle('is-scrolled', y > 10);
        if (y > 180 && self.direction === 1) nav.classList.add('is-hidden');
        else if (self.direction === -1) nav.classList.remove('is-hidden');
      }
    });
  })();

  /* ---------- Reticle cursor ---------- */
  (function cursor() {
    if (!finePointer) return;
    var root = $('.hx-cursor');
    if (!root) return;
    var ring = $('.hx-cursor-ring', root);
    var dot = $('.hx-cursor-dot', root);
    var label = $('.hx-cursor-label', root);

    var ringX = gsap.quickTo(ring, 'x', { duration: 0.4, ease: 'power3.out' });
    var ringY = gsap.quickTo(ring, 'y', { duration: 0.4, ease: 'power3.out' });
    var dotX = gsap.quickTo(dot, 'x', { duration: 0.12, ease: 'power2.out' });
    var dotY = gsap.quickTo(dot, 'y', { duration: 0.12, ease: 'power2.out' });

    var globeCanvas = $('.hero-globe-canvas');
    if (globeCanvas) globeCanvas.setAttribute('data-cursor', 'drag');

    doc.addEventListener('mousemove', function (e) {
      root.classList.remove('is-hidden');
      ringX(e.clientX); ringY(e.clientY);
      dotX(e.clientX); dotY(e.clientY);
    }, { passive: true });

    doc.addEventListener('mouseover', function (e) {
      var t = e.target.closest('[data-cursor], a, button, [role="button"]');
      root.classList.remove('is-link', 'is-view', 'is-drag');
      if (!t) { label.textContent = ''; return; }
      var mode = t.getAttribute('data-cursor');
      if (mode === 'view') { root.classList.add('is-view'); label.textContent = 'View'; }
      else if (mode === 'drag') { root.classList.add('is-drag'); label.textContent = 'Drag'; }
      else { root.classList.add('is-link'); label.textContent = ''; }
    });
    doc.addEventListener('mousedown', function () { root.classList.add('is-down'); });
    doc.addEventListener('mouseup', function () { root.classList.remove('is-down'); });
    doc.documentElement.addEventListener('mouseleave', function () { root.classList.add('is-hidden'); });
  })();

  /* ---------- Magnetic buttons ---------- */
  (function magnetic() {
    if (!finePointer) return;
    $$('[data-magnetic]').forEach(function (el) {
      var xTo = gsap.quickTo(el, 'x', { duration: 0.4, ease: 'power3.out' });
      var yTo = gsap.quickTo(el, 'y', { duration: 0.4, ease: 'power3.out' });
      el.addEventListener('mousemove', function (e) {
        var r = el.getBoundingClientRect();
        xTo((e.clientX - (r.left + r.width / 2)) * 0.22);
        yTo((e.clientY - (r.top + r.height / 2)) * 0.32);
      });
      el.addEventListener('mouseleave', function () {
        gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.45)' });
      });
    });
  })();

  /* ---------- Generic reveals ---------- */
  $$('[data-hx-reveal]').forEach(function (el) {
    gsap.fromTo(el,
      { opacity: 0, y: 24 },
      {
        opacity: 1, y: 0, duration: 1, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 88%', once: true }
      });
  });

  $$('[data-hx-rows]').forEach(function (group) {
    var rows = Array.prototype.slice.call(group.children);
    gsap.fromTo(rows,
      { opacity: 0, y: 34 },
      {
        opacity: 1, y: 0, duration: 1, ease: 'power3.out', stagger: 0.09,
        scrollTrigger: { trigger: group, start: 'top 84%', once: true }
      });
  });

  /* ---------- Stat counters ---------- */
  $$('[data-hx-count]').forEach(function (el) {
    var target = parseFloat(el.getAttribute('data-hx-count'));
    var prefix = el.getAttribute('data-hx-prefix') || '';
    var suffix = el.getAttribute('data-hx-suffix') || '';
    var state = { v: 0 };
    ScrollTrigger.create({
      trigger: el,
      start: 'top 82%',
      once: true,
      onEnter: function () {
        gsap.to(state, {
          v: target,
          duration: 1.8,
          ease: 'power3.out',
          onUpdate: function () { el.textContent = prefix + Math.round(state.v) + suffix; }
        });
      }
    });
  });

  /* ---------- Footer reveal ---------- */
  (function footerReveal() {
    var inner = $('.footer-inner');
    if (!inner) return;
    gsap.fromTo(inner, { opacity: 0, y: 36 }, {
      opacity: 1, y: 0, duration: 1.1, ease: 'power3.out',
      scrollTrigger: { trigger: '.footer', start: 'top 92%', once: true }
    });
  })();

  /* ---------- Section rail [ 01 / 09 ] ---------- */
  (function rail() {
    var rail = $('.hx-rail');
    if (!rail) return;
    var current = $('.hx-rail-current', rail);
    var name = $('.hx-rail-name', rail);
    var ticks = $$('.hx-rail-tick', rail);

    var footer = $('.footer');
    if (footer) {
      footer.setAttribute('data-hx-section', '09');
      footer.setAttribute('data-hx-name', 'Colophon');
    }
    $$('[data-hx-section]').forEach(function (sec) {
      var num = sec.getAttribute('data-hx-section');
      var secName = sec.getAttribute('data-hx-name') || '';
      ScrollTrigger.create({
        trigger: sec,
        start: 'top 50%',
        end: 'bottom 50%',
        onToggle: function (self) {
          if (!self.isActive) return;
          current.textContent = num;
          name.textContent = secName;
          ticks.forEach(function (t) {
            t.classList.toggle('is-active', t.getAttribute('data-rail') === num);
          });
        }
      });
    });

    if (maproom) {
      ScrollTrigger.create({
        trigger: maproom,
        start: 'top 55%',
        end: 'bottom 45%',
        onToggle: function (self) { rail.classList.toggle('is-dark', self.isActive); }
      });
    }
  })();

  /* ---------- Smooth anchor links ---------- */
  $$('[data-scroll-to]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var id = a.getAttribute('href');
      if (!id || id.charAt(0) !== '#') return;
      var target = $(id);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { duration: 1.6 });
    });
  });

  /* ---------- THE MAP ROOM — pinned horizontal traverse ---------- */
  (function maproomSetup() {
    if (!maproom || !track || !viewport) return;

    // Start fetching the plates well before the traverse pins.
    ScrollTrigger.create({
      trigger: maproom,
      start: 'top 160%',
      once: true,
      onEnter: warmPlates
    });
    ScrollTrigger.addEventListener('refresh', measurePlates);

    var maxX = function () {
      return Math.max(0, track.scrollWidth - viewport.clientWidth);
    };

    var canPin = window.matchMedia('(min-width: 1025px)').matches && finePointer && maxX() > 0;
    if (!canPin) { maproomNoPin(); return; }

    var tween = gsap.to(track, {
      x: function () { return -maxX(); },
      ease: 'none',
      scrollTrigger: {
        trigger: maproom,
        pin: '.hx-maproom-pin',
        start: 'top top',
        end: function () { return '+=' + Math.round(maxX() * 1.04); },
        scrub: 0.9,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: function (self) {
          if (progressBar) progressBar.style.transform = 'scaleX(' + self.progress + ')';
          setActivePlate(plateIndexAtCenter(-gsap.getProperty(track, 'x')));
        }
      }
    });

    // Plates drift gently against the traverse — alternating vertical offsets.
    plates.forEach(function (plate, i) {
      var frame = $('.hx-plate-frame', plate);
      if (!frame) return;
      gsap.fromTo(frame,
        { y: i % 2 ? 16 : -8 },
        {
          y: i % 2 ? -16 : 10,
          ease: 'none',
          scrollTrigger: {
            trigger: plate,
            containerAnimation: tween,
            start: 'left right',
            end: 'right left',
            scrub: true
          }
        });
    });

    // Type index → jump the traverse to the first plate of that type.
    typeButtons.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var type = btn.getAttribute('data-mtype');
        var plate = plates.filter(function (p) { return p.getAttribute('data-type') === type; })[0];
        var mx = maxX();
        if (!plate || !mx) return;
        var st = tween.scrollTrigger;
        var plateX = plate.offsetLeft - (viewport.clientWidth - plate.offsetWidth) / 2;
        var ratio = Math.max(0, Math.min(1, plateX / mx));
        lenis.scrollTo(st.start + ratio * (st.end - st.start), { duration: 1.4 });
      });
    });
  })();

  /* Recalculate once everything (fonts, layout) settles. */
  window.addEventListener('load', function () {
    ScrollTrigger.refresh();
  });
})();
