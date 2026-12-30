/* Envire user guide — navigation, search and screenshot viewer.
 *
 * To add a page: create the .html file from an existing page, then add it to
 * PAGES below. The sidebar, the "on this page" links, the previous/next links
 * and the search index are all built from this list and the pages' headings,
 * so nothing else needs updating. Give every h2/h3/h4 a unique id.
 */
(function () {
  'use strict';

  var PAGES = [
    { file: 'index.html',           title: 'Home' },
    { file: 'account.html',         title: 'Your account' },
    { file: 'tour.html',            title: 'Tour of Envire' },
    { file: 'venue-setup.html',     title: 'Set up your venue' },
    { file: 'utility-data.html',    title: 'Add utility data' },
    { file: 'events.html',          title: 'Events and reports' },
    { file: 'admin.html',           title: 'Administration' },
    { file: 'troubleshooting.html', title: 'Troubleshooting' }
  ];

  var here = (location.pathname.split('/').pop() || 'index.html');
  if (here.indexOf('.html') === -1) here = 'index.html';
  var main = document.querySelector('main');

  // ---------- Sidebar ----------
  var nav = document.getElementById('site-nav');
  var sectionLinks = [];
  if (nav) {
    var html = '' +
      '<a class="brand" href="index.html"><span class="brand-mark" aria-hidden="true">e</span>' +
      '<span class="brand-name">Envire user guide</span></a>' +
      '<button class="menu-toggle" type="button" aria-expanded="false">Menu</button>' +
      '<div class="search" role="search">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>' +
        '<input id="search-input" type="search" placeholder="Search the guide" autocomplete="off" aria-label="Search the guide" aria-controls="search-results" aria-expanded="false">' +
        '<kbd>/</kbd>' +
        '<ul id="search-results" class="search-results" role="listbox" hidden></ul>' +
      '</div>' +
      '<ul class="nav-pages">';
    PAGES.forEach(function (p) {
      var current = p.file === here;
      html += '<li><a href="' + p.file + '"' + (current ? ' class="current" aria-current="page"' : '') + '>' + esc(p.title) + '</a>';
      if (current && main) {
        var heads = main.querySelectorAll('h2[id]');
        if (heads.length) {
          html += '<ul>';
          heads.forEach(function (h) { html += '<li><a href="#' + h.id + '">' + esc(cleanText(h)) + '</a></li>'; });
          html += '</ul>';
        }
      }
      html += '</li>';
    });
    html += '</ul>';
    nav.innerHTML = html;

    var toggle = nav.querySelector('.menu-toggle');
    toggle.addEventListener('click', function () {
      var open = nav.classList.toggle('open');
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    sectionLinks = Array.prototype.slice.call(nav.querySelectorAll('.nav-pages ul a'));
    sectionLinks.forEach(function (a) {
      a.addEventListener('click', function () { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); });
    });
  }

  // Highlight the section in view.
  if (sectionLinks.length && 'IntersectionObserver' in window) {
    var obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          sectionLinks.forEach(function (l) { l.classList.toggle('active', l.getAttribute('href') === '#' + e.target.id); });
        }
      });
    }, { rootMargin: '0px 0px -75% 0px' });
    main.querySelectorAll('h2[id]').forEach(function (h) { obs.observe(h); });
  }

  // ---------- Previous / next ----------
  var idx = PAGES.findIndex(function (p) { return p.file === here; });
  if (main && idx !== -1) {
    var pager = document.createElement('nav');
    pager.className = 'pager';
    pager.setAttribute('aria-label', 'Previous and next page');
    var prev = PAGES[idx - 1], next = PAGES[idx + 1];
    pager.innerHTML =
      (prev ? '<a class="prev" href="' + prev.file + '"><small>Previous</small>' + esc(prev.title) + '</a>' : '<span></span>') +
      (next ? '<a class="next" href="' + next.file + '"><small>Next</small>' + esc(next.title) + '</a>' : '<span></span>');
    var footer = main.querySelector('footer');
    main.insertBefore(pager, footer || null);
  }

  // ---------- Screenshot viewer ----------
  var box = document.createElement('dialog');
  box.className = 'lightbox';
  box.setAttribute('aria-label', 'Enlarged screenshot');
  box.innerHTML = '<img alt=""><p></p>';
  document.body.appendChild(box);
  document.querySelectorAll('figure button').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var img = btn.querySelector('img');
      box.querySelector('img').src = img.src;
      box.querySelector('img').alt = img.alt;
      box.querySelector('p').textContent = img.alt;
      if (box.showModal) box.showModal();
    });
  });
  box.addEventListener('click', function () { box.close(); });

  // ---------- Search ----------
  var input = document.getElementById('search-input');
  var list = document.getElementById('search-results');
  var index = null, loading = null, partial = false, selected = -1, results = [];

  function loadIndex() {
    if (index) return Promise.resolve(index);
    if (loading) return loading;
    loading = Promise.all(PAGES.map(function (p) {
      if (p.file === here) return Promise.resolve(sectionsFrom(document, p));
      return fetch(p.file)
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
        .then(function (t) { return sectionsFrom(new DOMParser().parseFromString(t, 'text/html'), p); })
        .catch(function () { partial = true; return []; });
    })).then(function (all) { index = [].concat.apply([], all); return index; });
    return loading;
  }

  // Split a page into searchable sections, one per heading.
  function sectionsFrom(doc, page) {
    var root = doc.querySelector('main');
    if (!root) return [];
    var out = [];
    var cur = { page: page, id: '', title: page.title, text: '' };
    root.querySelectorAll('h1, h2, h3, h4, p, li, td, th, figcaption').forEach(function (el) {
      if (el.closest('.pager, footer')) return;
      if (/^H[1-4]$/.test(el.tagName)) {
        if (cur.text || cur.id) out.push(cur);
        cur = { page: page, id: el.id || cur.id, title: cleanText(el), text: '' };
      } else if (el.tagName === 'LI' && el.querySelector('p, ol, ul')) {
        // Nested list items: their children are indexed separately.
        var own = Array.prototype.filter.call(el.childNodes, function (n) { return !(n.nodeType === 1 && /^(OL|UL|P)$/.test(n.tagName)); })
          .map(function (n) { return n.textContent; }).join(' ');
        cur.text += ' ' + own;
      } else {
        cur.text += ' ' + el.textContent;
      }
    });
    out.push(cur);
    out.forEach(function (s) {
      s.text = s.text.replace(/\s+/g, ' ').trim();
      s.hay = (s.title + ' ' + s.text).toLowerCase();
      s.titleLower = s.title.toLowerCase();
    });
    return out;
  }

  function search(q) {
    var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!terms.length) return [];
    var hits = [];
    index.forEach(function (s) {
      var score = 0;
      for (var i = 0; i < terms.length; i++) {
        var t = terms[i];
        if (s.hay.indexOf(t) === -1) return;          // every term must appear
        if (s.titleLower.indexOf(t) !== -1) score += 10;
        score += Math.min(count(s.hay, t), 5);
      }
      if (s.titleLower.indexOf(q.toLowerCase()) !== -1) score += 15;   // whole phrase in title
      hits.push({ s: s, score: score });
    });
    hits.sort(function (a, b) { return b.score - a.score; });
    return hits.slice(0, 12).map(function (h) { return h.s; });
  }

  function render(q) {
    results = search(q);
    selected = -1;
    var terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    if (!results.length) {
      list.innerHTML = '<li class="r-empty">No results for “' + esc(q) + '”.' +
        (partial ? ' Some pages could not be searched; full search works once the site is hosted.' : '') + '</li>';
    } else {
      list.innerHTML = results.map(function (s, i) {
        var href = s.page.file + (s.id ? '#' + s.id : '');
        return '<li role="option"><a href="' + href + '" data-i="' + i + '">' +
          '<span class="r-page">' + esc(s.page.title) + '</span>' +
          '<span class="r-title">' + highlight(s.title, terms) + '</span>' +
          '<span class="r-snippet">' + highlight(snippet(s.text, terms), terms) + '</span></a></li>';
      }).join('');
    }
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); selected = -1; }

  function move(d) {
    var links = list.querySelectorAll('a');
    if (!links.length) return;
    selected = (selected + d + links.length) % links.length;
    links.forEach(function (a, i) { a.classList.toggle('selected', i === selected); });
    links[selected].scrollIntoView({ block: 'nearest' });
  }

  if (input && list) {
    var timer;
    input.addEventListener('focus', loadIndex);
    input.addEventListener('input', function () {
      clearTimeout(timer);
      var q = input.value.trim();
      if (!q) { close(); return; }
      timer = setTimeout(function () { loadIndex().then(function () { render(q); }); }, 80);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter') {
        var links = list.querySelectorAll('a');
        var target = links[selected >= 0 ? selected : 0];
        if (target) { e.preventDefault(); go(target.getAttribute('href')); }
      } else if (e.key === 'Escape') { close(); input.blur(); }
    });
    list.addEventListener('click', function (e) {
      var a = e.target.closest('a');
      if (a) { e.preventDefault(); go(a.getAttribute('href')); }
    });
    document.addEventListener('click', function (e) { if (!e.target.closest('.search')) close(); });
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && document.activeElement !== input && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
        e.preventDefault(); input.focus();
      }
    });
  }

  function go(href) {
    close();
    if (nav) nav.classList.remove('open');
    var parts = href.split('#');
    if (parts[0] === here && parts[1]) {
      location.hash = '';            // re-trigger :target highlight
      location.hash = parts[1];
    } else {
      location.href = href;
    }
  }

  // ---------- Helpers ----------
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function cleanText(el) {
    var c = el.cloneNode(true);
    c.querySelectorAll('.badge').forEach(function (b) { b.remove(); });
    return c.textContent.replace(/\s+/g, ' ').trim();
  }
  function count(hay, t) { var n = 0, i = 0; while ((i = hay.indexOf(t, i)) !== -1) { n++; i += t.length; } return n; }
  function snippet(text, terms) {
    var lower = text.toLowerCase(), at = -1;
    terms.forEach(function (t) { var i = lower.indexOf(t); if (i !== -1 && (at === -1 || i < at)) at = i; });
    if (at === -1) return text.slice(0, 120) + (text.length > 120 ? '…' : '');
    var start = Math.max(0, at - 50), end = Math.min(text.length, at + 90);
    return (start > 0 ? '…' : '') + text.slice(start, end) + (end < text.length ? '…' : '');
  }
  function highlight(s, terms) {
    var out = esc(s);
    terms.forEach(function (t) {
      var re = new RegExp('(' + esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      out = out.replace(/(<[^>]*>)|([^<]+)/g, function (m, tag, txt) { return tag || txt.replace(re, '<mark>$1</mark>'); });
    });
    return out;
  }
})();
