/* Site-wide fixes: contact form, background video pause control, link names. */
(function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Contact form. The Elementor form used to post to WordPress (admin-ajax.php),
  // which no longer exists. We intercept the submit in the capture phase, before
  // Elementor's own handler, and send it to /api/contact.
  // ---------------------------------------------------------------------------
  function labelFor(form, input) {
    var lab = input.id && form.querySelector('label[for="' + input.id + '"]');
    var text = lab ? lab.textContent : input.getAttribute('aria-label') || input.placeholder || input.name;
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  function setStatus(form, msg, ok) {
    var box = form.querySelector('.sahar-form-status');
    if (!box) {
      box = document.createElement('div');
      box.className = 'sahar-form-status';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      form.appendChild(box);
    }
    box.className = 'sahar-form-status ' + (ok ? 'is-ok' : 'is-error');
    box.textContent = msg;
  }

  document.addEventListener(
    'submit',
    function (e) {
      var form = e.target;
      if (!form || !form.classList || !form.classList.contains('elementor-form')) return;
      e.preventDefault();
      e.stopImmediatePropagation();

      if (typeof form.reportValidity === 'function' && !form.reportValidity()) return;

      var fields = [];
      var inputs = form.querySelectorAll('input[name^="form_fields"], textarea[name^="form_fields"], select[name^="form_fields"]');
      for (var i = 0; i < inputs.length; i++) {
        var el = inputs[i];
        if (el.type === 'hidden') continue;
        if ((el.type === 'checkbox' || el.type === 'radio') && !el.checked) continue;
        fields.push({ label: labelFor(form, el), type: el.type, value: el.value });
      }
      var hp = form.querySelector('input[name="sahar_hp"]');
      var btn = form.querySelector('button[type="submit"]');
      if (btn) btn.disabled = true;
      setStatus(form, 'שולח…', true);

      fetch('/api/contact/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: fields,
          page: location.pathname,
          title: document.title,
          hp: hp ? hp.value : '',
        }),
      })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, body: j }; });
        })
        .then(function (res) {
          if (res.ok) {
            form.reset();
            setStatus(form, 'תודה! הפרטים התקבלו ונחזור אליך בהקדם.', true);
            if (typeof window.gtag === 'function') {
              window.gtag('event', 'generate_lead', { form_location: location.pathname });
            }
          } else {
            setStatus(form, (res.body && res.body.error) || 'השליחה נכשלה. אפשר להתקשר אלינו: 077-5439142', false);
          }
        })
        .catch(function () {
          setStatus(form, 'השליחה נכשלה. אפשר להתקשר אלינו: 077-5439142', false);
        })
        .then(function () {
          if (btn) btn.disabled = false;
        });
    },
    true
  );

  // ---------------------------------------------------------------------------
  // Background videos: add a pause/play button (WCAG 2.2.2), and respect
  // "reduce motion" system settings.
  // ---------------------------------------------------------------------------
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function addVideoToggles() {
    var vids = document.querySelectorAll('video.elementor-background-video-hosted');
    for (var i = 0; i < vids.length; i++) {
      (function (v) {
        if (v.dataset.saharToggle) return;
        v.dataset.saharToggle = '1';
        var host = v.closest('.elementor-background-video-container') || v.parentElement;
        var section = host && host.parentElement;
        if (!section) return;
        if (getComputedStyle(section).position === 'static') section.style.position = 'relative';
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'sahar-video-toggle';
        function sync() {
          var paused = v.paused;
          b.textContent = paused ? 'הפעלת וידאו' : 'עצירת וידאו';
          b.setAttribute('aria-label', paused ? 'הפעלת וידאו הרקע' : 'עצירת וידאו הרקע');
        }
        b.addEventListener('click', function () {
          if (v.paused) { v.play(); } else { v.pause(); }
          v.dataset.saharUserPaused = v.paused ? '1' : '';
          sync();
        });
        // Show the button only once the video actually starts (Elementor
        // doesn't load background videos on every screen size).
        b.hidden = !(v.currentSrc && !v.paused);
        v.addEventListener('play', function () {
          b.hidden = false;
          if (v.dataset.saharUserPaused === '1' || reduce) v.pause();
          sync();
        });
        v.addEventListener('pause', sync);
        if (reduce) { v.dataset.saharUserPaused = '1'; v.pause(); }
        section.appendChild(b);
        sync();
      })(vids[i]);
    }
  }

  // ---------------------------------------------------------------------------
  // Any link still without an accessible name gets one from its image or address.
  // ---------------------------------------------------------------------------
  function nameLinks() {
    var links = document.querySelectorAll('a[href]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      if (a.textContent.trim() || a.getAttribute('aria-label') || a.getAttribute('aria-labelledby') || a.title) continue;
      var img = a.querySelector('img[alt]:not([alt=""])');
      if (img) continue;
      var inner = a.querySelector('[aria-label]');
      var name = inner ? inner.getAttribute('aria-label') : '';
      if (!name) {
        try {
          var u = new URL(a.href, location.href);
          name = u.hostname === location.hostname ? 'סהר פרסום ותקשורת' : u.hostname.replace(/^www\./, '');
        } catch (err) { name = 'קישור'; }
      }
      if (a.target === '_blank') name += ' (נפתח בחלון חדש)';
      a.setAttribute('aria-label', name);
    }
  }

  function run() {
    addVideoToggles();
    nameLinks();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }
  // Elementor sets up background videos after load, so check once more.
  window.addEventListener('load', function () { setTimeout(addVideoToggles, 500); });
})();
