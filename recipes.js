/* ==========================================================================
   CareConnect SG — Healthy Recipe Finder (TheMealDB, no API key needed)
   Loaded with `defer` after app.js on resources.html.
   ========================================================================== */
(function initRecipeFinder() {
  'use strict';

  var API_BASE = 'https://www.themealdb.com/api/json/v1/1/filter.php?i=';
  var TIMEOUT_MS = 8000;
  var INITIAL_LIMIT = 9;
  var STEP = 6;

  var form = document.getElementById('recipeFinderForm');
  var input = document.getElementById('recipeIngredientInput');
  var submitBtn = document.getElementById('recipeSubmitBtn');
  var statusEl = document.getElementById('recipeStatus');
  var gridEl = document.getElementById('recipeGrid');
  var moreWrap = document.getElementById('recipeMore');
  var moreBtn = document.getElementById('recipeMoreBtn');
  if (!form || !input || !submitBtn || !statusEl || !gridEl) return;

  var card = form.closest('.recipe-finder-card') || document;
  var chips = Array.prototype.slice.call(card.querySelectorAll('[data-ingredient]'));
  var escapeHtml = (window.CC && window.CC.escapeHtml) || function (s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  var meals = [];
  var visible = INITIAL_LIMIT;
  var lastIngredient = '';
  var activeController = null;

  function setStatus(html, isError) {
    statusEl.innerHTML = html ? '<div class="alert' + (isError ? ' alert-error' : '') + '">' + html + '</div>' : '';
  }

  function setBusy(busy) {
    submitBtn.disabled = busy;
    gridEl.setAttribute('aria-busy', String(busy));
  }

  function setActiveChip(ingredient) {
    chips.forEach(function (chip) {
      chip.setAttribute('aria-pressed', String((chip.dataset.ingredient || '').toLowerCase() === ingredient));
    });
  }

  function updateCount() {
    setStatus('Showing <strong>' + Math.min(visible, meals.length) + '</strong> of <strong>' + meals.length +
      '</strong> home-cooked ideas with <strong>' + escapeHtml(lastIngredient) + '</strong>.');
  }

  function plateFallback() {
    return '<div class="rf-plate-fallback">' +
      '<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="9"></circle><circle cx="12" cy="12" r="5"></circle></svg>' +
      '<span>No photo available</span></div>';
  }

  function renderSkeletons() {
    var one = '<div class="rf-skeleton-card" aria-hidden="true"><div class="rf-skeleton-img"></div>' +
      '<div class="rf-skeleton-body"><div class="rf-skeleton-line"></div><div class="rf-skeleton-line short"></div></div></div>';
    gridEl.innerHTML = new Array(INITIAL_LIMIT + 1).join(one);
    if (moreWrap) moreWrap.hidden = true;
  }

  function mealCard(meal) {
    var name = escapeHtml(meal.strMeal || 'Home-cooked meal');
    var id = encodeURIComponent(String(meal.idMeal || '').trim());
    var thumb = typeof meal.strMealThumb === 'string' ? meal.strMealThumb.trim() : '';
    var media = thumb
      ? '<img src="' + escapeHtml(thumb) + '" alt="" loading="lazy" decoding="async" width="700" height="438" />'
      : plateFallback();
    return '<article class="rf-meal-card">' +
      '<div class="rf-thumb-wrap">' + media + '</div>' +
      '<div class="rf-meal-body">' +
        '<h3 class="rf-meal-title">' + name + '</h3>' +
        '<a class="rf-recipe-link" href="https://www.themealdb.com/meal/' + id + '" target="_blank" rel="noopener noreferrer">' +
          'See recipe <span aria-hidden="true">&nearr;</span><span class="sr-only"> for ' + name + ' (opens in a new tab)</span>' +
        '</a>' +
      '</div>' +
    '</article>';
  }

  function render(focusIndex) {
    gridEl.innerHTML = meals.slice(0, visible).map(mealCard).join('');

    gridEl.querySelectorAll('.rf-thumb-wrap img').forEach(function (img) {
      img.addEventListener('error', function () {
        if (img.parentElement) img.parentElement.innerHTML = plateFallback();
      }, { once: true });
    });

    var remaining = meals.length - visible;
    if (moreWrap && moreBtn) {
      moreWrap.hidden = remaining <= 0;
      moreBtn.textContent = 'Show more ideas (' + remaining + ' more)';
    }

    // After "show more", move focus to the first new card so keyboard users keep their place.
    if (typeof focusIndex === 'number') {
      var target = gridEl.children[focusIndex];
      var link = target && target.querySelector('a');
      if (link) link.focus();
    }
  }

  function search(raw) {
    var ingredient = String(raw || '').trim();
    if (!ingredient) {
      meals = [];
      gridEl.innerHTML = '';
      if (moreWrap) moreWrap.hidden = true;
      setStatus('<span><strong>Type an ingredient first</strong>, for example chicken, salmon, spinach, egg or oats.</span>', true);
      input.focus();
      return;
    }

    lastIngredient = ingredient;
    visible = INITIAL_LIMIT;
    setActiveChip(ingredient.toLowerCase());

    if (activeController) activeController.abort();
    var controller = new AbortController();
    activeController = controller;
    var timedOut = false;
    var timeoutId = setTimeout(function () { timedOut = true; controller.abort(); }, TIMEOUT_MS);

    setBusy(true);
    setStatus('Searching for recipes with <strong>' + escapeHtml(ingredient) + '</strong>…');
    renderSkeletons();

    // TheMealDB expects underscores for multi-word ingredients, e.g. "chicken_breast".
    var query = encodeURIComponent(ingredient.toLowerCase().replace(/\s+/g, '_'));

    Promise.resolve()
      .then(function () {
        if (navigator.onLine === false) throw new Error('offline');
        return fetch(API_BASE + query, { signal: controller.signal });
      })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        if (controller !== activeController) return; // a newer search replaced this one
        meals = data && Array.isArray(data.meals) ? data.meals : [];
        if (!meals.length) {
          gridEl.innerHTML = '';
          setStatus('No recipes found for <strong>' + escapeHtml(ingredient) +
            '</strong>. Try <strong>chicken</strong>, <strong>salmon</strong> or <strong>egg</strong>.');
          return;
        }
        updateCount();
        render();
      })
      .catch(function () {
        if (controller !== activeController) return; // aborted on purpose by a newer search
        meals = [];
        gridEl.innerHTML = '';
        var reason = timedOut
          ? 'The recipe service took too long to respond.'
          : navigator.onLine === false
            ? 'You seem to be offline.'
            : 'The recipe service isn\u2019t available right now.';
        setStatus('<span>' + reason + '</span><button type="button" class="btn btn-sm" data-retry>Try again</button>', true);
        var retry = statusEl.querySelector('[data-retry]');
        retry.addEventListener('click', function () { search(lastIngredient); });
        retry.focus();
      })
      .then(function () {
        clearTimeout(timeoutId);
        if (controller === activeController) {
          activeController = null;
          setBusy(false);
        }
      });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    search(input.value);
  });

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      input.value = chip.dataset.ingredient;
      search(chip.dataset.ingredient);
    });
  });

  if (moreBtn) {
    moreBtn.addEventListener('click', function () {
      var firstNew = visible;
      visible += STEP;
      updateCount();
      render(firstNew);
    });
  }
})();