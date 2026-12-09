// Token Launch Radar dashboard: renders window.RADAR with no fetch and no network.
// Tabs: Pre-token (the ranked board) and Live token (the market's own values, apart).
// Every filter and sort runs on the snapshot data loaded from ../data.js.

(function () {
  'use strict';

  var data = window.RADAR;
  var tbody = document.getElementById('rows');
  var empty = document.getElementById('empty');
  var stats = document.getElementById('stats');
  var searchInput = document.getElementById('search');
  var categorySelect = document.getElementById('category');
  var chainSelect = document.getElementById('chain');
  var sortSelect = document.getElementById('sort');
  var pointsBox = document.getElementById('points');
  var detail = document.getElementById('detail');
  var detailBody = document.getElementById('detail-body');
  var valueHead = document.querySelector('#board thead tr th:nth-child(6)');
  var sortImplied = sortSelect.querySelector('option[value="implied"]');

  var state = { tab: 'pre', search: '', category: '', chain: '', sort: 'implied', points: false, selected: null };

  if (!data || !Array.isArray(data.rows)) {
    stats.textContent = 'No radar data loaded.';
    return;
  }

  document.getElementById('source').textContent = data.source.indexOf(',') >= 0
    ? data.source.slice(0, data.source.indexOf(',')) + ', ' + data.as_of
    : data.source;
  document.getElementById('model-ver').textContent = data.model_version;
  document.getElementById('formula').textContent = data.model.formula;
  document.getElementById('counts').textContent =
    data.board_size + ' ranked · ' + data.watchlist_size + ' watchlist · ' + data.live_size + ' live';

  // ------------------------------------------------------------ formatting

  function money(n) {
    if (n === null || n === undefined) return '—';
    var abs = Math.abs(n);
    if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (abs >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
    return '$' + n;
  }

  function pct(n) {
    if (n === null || n === undefined) return '—';
    return (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  }

  function ageText(n) {
    if (n === null || n === undefined) return '—';
    if (n >= 365) return (n / 365).toFixed(1) + 'y';
    return n + 'd';
  }

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  // ------------------------------------------------------------ data views

  function currentList() {
    if (state.tab === 'live') {
      return data.live.map(function (r, i) {
        return {
          rank: i + 1, slug: r.slug, name: r.name, category: r.category, chains: r.chains,
          tvl_usd: r.tvl_usd, change_7d: r.change_7d, age_days: null,
          implied_value_usd: r.mcap_usd, mcap_usd: r.mcap_usd, live: true
        };
      });
    }
    return data.rows;
  }

  function filtered() {
    var q = state.search.trim().toLowerCase();
    var list = currentList().filter(function (r) {
      if (q && r.name.toLowerCase().indexOf(q) < 0 && r.slug.toLowerCase().indexOf(q) < 0) return false;
      if (state.category && r.category !== state.category) return false;
      if (state.chain && r.chains.indexOf(state.chain) < 0) return false;
      if (state.points && state.tab === 'pre' && !r.points_program) return false;
      if (state.points && state.tab === 'live') return false;
      return true;
    });
    var key = state.sort;
    list.sort(function (a, b) {
      if (key === 'tvl') return b.tvl_usd - a.tvl_usd;
      if (key === 'change') return (b.change_7d === null ? -Infinity : b.change_7d) - (a.change_7d === null ? -Infinity : a.change_7d);
      if (key === 'age') return (b.age_days === null ? -1 : b.age_days) - (a.age_days === null ? -1 : a.age_days);
      return (b.implied_value_usd === null ? -1 : b.implied_value_usd) - (a.implied_value_usd === null ? -1 : a.implied_value_usd)
        || (a.slug < b.slug ? -1 : 1);
    });
    return list;
  }

  // ------------------------------------------------------------ rendering

  function fillSelect(select, values, keep) {
    var first = select.querySelector('option');
    select.textContent = '';
    select.appendChild(first);
    values.forEach(function (v) {
      var opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      select.appendChild(opt);
    });
    select.value = values.indexOf(keep) >= 0 ? keep : '';
    return select.value;
  }

  function refreshFilters() {
    var list = currentList();
    var categories = [];
    var chains = [];
    list.forEach(function (r) {
      if (r.category && categories.indexOf(r.category) < 0) categories.push(r.category);
      r.chains.forEach(function (c) { if (chains.indexOf(c) < 0) chains.push(c); });
    });
    categories.sort();
    chains.sort();
    state.category = fillSelect(categorySelect, categories, state.category);
    state.chain = fillSelect(chainSelect, chains, state.chain);
  }

  function render() {
    var list = filtered();
    tbody.textContent = '';
    empty.hidden = list.length > 0;
    list.forEach(function (r) {
      var tr = document.createElement('tr');
      tr.className = 'row';
      tr.dataset.slug = r.slug;
      if (state.selected === r.slug) tr.classList.add('selected');
      tr.appendChild(el('td', 'num', String(r.rank)));
      var nameCell = el('td');
      nameCell.appendChild(el('span', 'name', r.name));
      nameCell.appendChild(el('span', 'sub', r.slug + (r.category ? ' · ' + r.category : '')));
      tr.appendChild(nameCell);
      tr.appendChild(el('td', 'num', money(r.tvl_usd)));
      tr.appendChild(el('td', 'num', pct(r.change_7d)));
      tr.appendChild(el('td', 'num', ageText(r.age_days)));
      tr.appendChild(el('td', 'num', money(r.implied_value_usd)));
      var tokenCell = el('td');
      if (state.tab === 'live') {
        tokenCell.appendChild(el('span', 'badge live', 'Live token'));
      } else {
        tokenCell.appendChild(el('span', 'badge none', 'No token recorded'));
        if (r.points_program) tokenCell.appendChild(document.createTextNode(' '));
        if (r.points_program) tokenCell.appendChild(el('span', 'badge', 'Points'));
      }
      tr.appendChild(tokenCell);
      tr.addEventListener('click', function () { openDetail(r); });
      tbody.appendChild(tr);
    });
    var total = currentList().length;
    stats.textContent = list.length + ' of ' + total + (state.tab === 'pre' ? ' pre-token protocols' : ' live-token protocols');
  }

  // ------------------------------------------------------------ detail view

  function modelRow(label, value) {
    var div = el('div');
    div.appendChild(el('span', null, label));
    div.appendChild(el('span', null, value));
    return div;
  }

  function openDetail(r) {
    state.selected = r.slug;
    render();
    detailBody.textContent = '';
    detailBody.appendChild(el('h2', null, r.name));
    detailBody.appendChild(el('p', 'sub', r.slug + (r.category ? ' · ' + r.category : '') + ' · ' + (r.chains.join(', ') || 'no chain listed')));
    if (r.live) {
      detailBody.appendChild(el('p', null, 'This protocol already trades. The board shows the market\u2019s own value for it and never mixes it into the pre-token ranking.'));
      var liveBox = el('div', 'model');
      liveBox.appendChild(modelRow('Market cap', money(r.mcap_usd)));
      liveBox.appendChild(modelRow('TVL', money(r.tvl_usd)));
      liveBox.appendChild(modelRow('7d change', pct(r.change_7d)));
      detailBody.appendChild(liveBox);
    } else {
      var m = r.model;
      var box = el('div', 'model');
      box.appendChild(modelRow('TVL', money(r.tvl_usd)));
      box.appendChild(modelRow('Category multiple', String(m.category_multiple)));
      box.appendChild(modelRow('Momentum (7d ' + pct(r.change_7d) + ')', String(m.momentum_multiplier)));
      box.appendChild(modelRow('Maturity (' + (r.age_days === null ? 'listed date unknown, 365d assumed' : r.age_days + ' days') + ')', String(m.maturity_multiplier)));
      box.appendChild(modelRow('Implied value', money(r.implied_value_usd)));
      detailBody.appendChild(el('h3', null, 'Model — how the implied value is built'));
      detailBody.appendChild(box);
      detailBody.appendChild(el('p', null, 'TVL × ' + m.category_multiple + ' × ' + m.momentum_multiplier + ' × ' + m.maturity_multiplier + ' = ' + money(r.implied_value_usd) + '. The category multiple is the median market-cap/TVL of listed protocols in this category.'));
      detailBody.appendChild(el('h3', null, 'Token status'));
      detailBody.appendChild(el('p', null, 'No token recorded in the snapshot (no market cap, CoinGecko id or symbol).' + (r.points_program ? ' Verified points program: ' + r.points_program + '.' : ' No verified points program found in our check.')));
      detailBody.appendChild(el('h3', null, 'Farm plan — ' + (r.plan_source === 'researched' ? 'researched' : 'standard')));
      var ol = document.createElement('ol');
      r.farm_steps.forEach(function (s) { ol.appendChild(el('li', null, s)); });
      detailBody.appendChild(ol);
      if (r.evidence_urls && r.evidence_urls.length > 0) {
        detailBody.appendChild(el('h3', null, 'Evidence (plain text, not links)'));
        r.evidence_urls.forEach(function (u) { detailBody.appendChild(el('p', 'evidence', u)); });
      }
    }
    detail.hidden = false;
  }

  function closeDetail() {
    state.selected = null;
    detail.hidden = true;
    render();
  }

  // ------------------------------------------------------------ events

  document.querySelectorAll('.tab').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.tab = btn.dataset.tab;
      state.selected = null;
      detail.hidden = true;
      document.querySelectorAll('.tab').forEach(function (b) {
        var on = b === btn;
        b.classList.toggle('active', on);
        b.setAttribute('aria-pressed', String(on));
      });
      var live = state.tab === 'live';
      valueHead.textContent = live ? 'Market cap' : 'Implied value';
      sortImplied.textContent = live ? 'Market cap' : 'Implied value';
      pointsBox.checked = false;
      state.points = false;
      pointsBox.disabled = live;
      refreshFilters();
      render();
    });
  });

  searchInput.addEventListener('input', function () { state.search = searchInput.value; render(); });
  categorySelect.addEventListener('change', function () { state.category = categorySelect.value; render(); });
  chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; render(); });
  sortSelect.addEventListener('change', function () { state.sort = sortSelect.value; render(); });
  pointsBox.addEventListener('change', function () { state.points = pointsBox.checked; render(); });
  document.getElementById('close').addEventListener('click', closeDetail);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !detail.hidden) closeDetail(); });

  refreshFilters();
  render();
})();
