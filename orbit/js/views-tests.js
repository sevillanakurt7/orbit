/* ORBIT — views: Project (overview, traceability, test log), Admin → Security & audit, Admin → Database */
(function () {
  const O = window.ORBIT, UI = O.ui, S = O.store, h = UI.h;
  const V = (O.views = O.views || {});
  const refresh = () => O.render();
  const resTone = { Pass: 'ok', Fail: 'bad', 'Not run': 'mute' };

  const checkList = (checks) => h('ul', { class: 'checks' }, checks.map((c) =>
    h('li', { class: c.ok ? 'ok' : 'bad' }, UI.icon(c.ok ? 'check' : 'x', 16), h('div', null, h('strong', null, c.name), h('small', null, c.detail)))));

  function download(name, text, type) {
    const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name });
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ====================================================================
   * Project page
   * ==================================================================== */
  V.project = function (tab) {
    const tabs = [['', 'Overview'], ['trace', 'Traceability'], ['tests', 'Test log']];
    const nav = h('nav', { class: 'tabs', 'aria-label': 'Project sections' }, tabs.map(([k, l]) =>
      h('a', { href: '#/project' + (k ? '/' + k : ''), class: (tab || '') === k ? 'on' : '' }, l)));
    const body = tab === 'trace' ? traceTab() : tab === 'tests' ? testsTab() : overviewTab();
    return h('div', { class: 'page' }, UI.pageHead('Project', 'The documentation behind this prototype — CSC 106 · Team ORBIT'), nav, body);
  };

  function overviewTab() {
    return h('div', null,
      h('section', { class: 'panel intro' },
        h('div', { class: 'brand-lg' }, UI.logo(44), h('div', null, h('h2', null, 'ORBIT'), h('p', null, 'Andrei Cocolumber: Lumber Inventory and Order Monitoring System'))),
        h('p', null, 'A browser-based record for a coconut-lumber business: what is in stock, how it moved, and where each customer order stands. It supports the work of counting, cutting, loading and delivering — it does not replace it.'),
        h('div', { class: 'team' }, O.TEAM.map(([n, r]) => h('div', null, h('b', null, n), h('span', null, r))))),
      h('section', { class: 'panel' }, h('h2', null, 'Incremental delivery'),
        h('ol', { class: 'incs' }, O.INCREMENTS.map(([n, t, d]) => h('li', null, h('span', { class: 'n' }, n), h('div', null, h('strong', null, t), h('small', null, d), UI.pill('In this prototype', 'accent')))))),
      h('section', { class: 'panel' }, h('h2', null, 'Pending owner decisions'),
        h('p', { class: 'muted' }, 'ORBIT does not invent business rules. These stay manual or switched off until the owner confirms them.'),
        h('div', { class: 'pending' }, O.PENDING.map(([t, d, w]) => h('div', null, h('strong', null, t), h('p', null, d), h('small', null, w))))));
  }

  /* ====================================================================
   * Traceability: FR, NFR, data entities
   * ==================================================================== */
  function tcChips(ids) {
    const latest = S.latestTests();
    return h('span', { class: 'chips' }, ids.map((id) => h('a', { href: '#/project/tests', class: 'chip ' + (resTone[(latest[id] || {}).result] || 'mute') }, id)));
  }

  function traceTab() {
    const pri = { M: 'Must', S: 'Should' };
    return h('div', null,
      h('p', { class: 'note top' }, 'Follows the SRS traceability matrix (§9). Test-case chips are coloured by their latest recorded result: green = pass, red = fail, grey = not run yet.'),
      h('section', { class: 'panel' }, h('h2', null, 'Functional requirements'),
        h('div', { class: 'rows' },
          h('div', { class: 'row head fr-4' }, h('span', null, 'Requirement'), h('span', { class: 'hide-sm' }, 'SRS status'), h('span', null, 'Where in ORBIT'), h('span', null, 'Tests')),
          O.REQS.map(([id, t, p, s, m, href]) => h('div', { class: 'row fr-4' },
            h('span', null, h('strong', null, `${id} · ${pri[p]}`), h('small', null, t)),
            h('span', { class: 'hide-sm' }, UI.pill(s, /Pending|confirm/i.test(s) ? 'warn' : 'mute')),
            h('a', { class: 'link', href }, m), tcChips(O.FR_TC[id] || []))))),
      h('section', { class: 'panel' }, h('h2', null, 'Quality requirements'),
        h('div', { class: 'rows' },
          h('div', { class: 'row head nfr-4' }, h('span', null, 'Requirement'), h('span', null, 'How ORBIT meets it'), h('span', { class: 'hide-sm' }, 'Evidence'), h('span', null, 'Test')),
          O.NFRS.map(([id, cat, req, how, where, tc]) => h('div', { class: 'row nfr-4' },
            h('span', null, h('strong', null, `${id} · ${cat}`), h('small', null, req)),
            h('span', { class: 'muted small-text' }, how), h('span', { class: 'hide-sm small-text' }, where), tcChips([tc]))))),
      h('section', { class: 'panel' }, h('h2', null, 'Data entities → database tables'),
        h('p', { class: 'muted' }, 'SRS §6.1. Full detail and relationships are in Admin → Database and docs/DATABASE.md.'),
        h('div', { class: 'rows' },
          h('div', { class: 'row head ent-3' }, h('span', null, 'SRS entity'), h('span', null, 'Table · key'), h('span', { class: 'hide-sm' }, 'Links')),
          O.SCHEMA.map((s) => h('div', { class: 'row ent-3' }, h('strong', null, s.entity), h('span', null, h('code', null, s.table), ' · ', s.key), h('small', { class: 'hide-sm' }, s.fks || '—')))),
        h('p', { class: 'note' }, O.SCHEMA_NOTE)));
  }

  /* ====================================================================
   * Test log (SRS §9 test cases) — evidence is recorded by people, never auto-passed
   * ==================================================================== */
  function openRecord(tc) {
    const result = UI.select(['Pass', 'Fail', 'Not run'], 'Pass');
    const note = h('textarea', { rows: '2', placeholder: 'What happened? Required when a test fails.' });
    UI.modal({
      title: `${tc.id} · record result`,
      content: h('div', { class: 'form-grid' },
        h('div', { class: 'span-2' }, h('strong', null, tc.title), h('p', { class: 'muted small-text' }, 'Steps: ' + tc.steps), h('p', { class: 'muted small-text' }, 'Expected: ' + tc.expected)),
        UI.field('Result', result), UI.field('Browser', h('input', { type: 'text', value: S.browserName(), readOnly: true })),
        h('div', { class: 'span-2' }, UI.field('Note', note))),
      submitLabel: 'Save result',
      onSubmit() {
        const r = S.recordTest(tc.id, result.value, note.value);
        if (!r.ok) return r.errors;
        UI.toast(`${tc.id}: ${result.value}`); refresh();
      },
    });
  }

  function runPerf(out) {
    out.replaceChildren(h('p', { class: 'muted' }, 'Measuring with 1,000 synthetic movements and 1,000 synthetic orders…'));
    setTimeout(() => {
      const rows = S.withSynthetic(1000, () => {
        const stage = h('div', { class: 'perf-stage' });
        document.body.appendChild(stage);
        const time = (fn) => { const t0 = performance.now(); stage.replaceChildren(fn()); void stage.offsetHeight; return performance.now() - t0; };
        const r = [
          ['Inventory list (110 items, 1,000 movements)', time(() => V.inventory())],
          ['Orders list (1,000 orders)', time(() => V.orders())],
          ['Overview summaries', time(() => V.dashboard())],
        ];
        stage.remove();
        return r;
      });
      const checks = rows.map(([name, ms]) => ({ name, ok: ms <= 3000, detail: `${Math.round(ms)} ms · target ≤ 3,000 ms` }));
      out.replaceChildren(checkList(checks),
        h('p', { class: 'note' }, 'Measured in this browser on this device with local data; network time is not included. Synthetic records are removed immediately and never saved. Record the outcome against TC-019 yourself.'));
    }, 60);
  }

  function testsTab() {
    const latest = S.latestTests();
    const all = S.tests();
    const counts = { Pass: 0, Fail: 0, 'Not run': 0 };
    O.TESTS.forEach((t) => { counts[(latest[t.id] || { result: 'Not run' }).result]++; });
    const passBrowsers = [...new Set(all.filter((t) => t.tcId === 'TC-023' && t.result === 'Pass').map((t) => t.browser))];
    const quick = h('div', { class: 'quick-out' });
    const stat = (k, v, tone) => h('div', { class: 'stat' }, h('span', null, k), h('b', { class: tone }, v));

    return h('div', null,
      h('section', { class: 'stats' }, stat('Passed', counts.Pass), stat('Failed', counts.Fail), stat('Not run', counts['Not run']),
        h('div', { class: 'stat' }, h('span', null, 'Browsers (TC-023)'), h('b', null, String(passBrowsers.length)), h('small', null, passBrowsers.join(', ') || 'none yet — need 2'))),
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h2', null, 'Quick checks'),
          h('div', { class: 'actions' },
            UI.btn('Integrity check', { icon: 'shield', onclick: () => { quick.replaceChildren(checkList(S.integrity())); } }),
            UI.btn('Performance check', { icon: 'swap', onclick: () => runPerf(quick) }),
            UI.btn('Export log (CSV)', { icon: 'download', onclick() {
              const q = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
              const lines = [['TC', 'Covers', 'Title', 'Result', 'Tester', 'When', 'Browser', 'Note'].map(q).join(',')];
              all.slice().reverse().forEach((t) => { const tc = O.TESTS.find((x) => x.id === t.tcId) || {}; lines.push([t.tcId, tc.covers, tc.title, t.result, t.tester, t.at, t.browser, t.note].map(q).join(',')); });
              download(`orbit-test-log-${UI.today()}.csv`, lines.join('\n'), 'text/csv'); UI.toast('Test log exported');
            } }))),
        quick),
      h('p', { class: 'note top' }, 'Test steps are drafted from the SRS acceptance criteria — replace the wording with your team’s approved test cases if they differ. Results are only recorded when a person presses Record; nothing is marked as passed automatically.'),
      h('div', { class: 'rows' },
        h('div', { class: 'row head tc-4' }, h('span', null, 'Test'), h('span', null, 'Description'), h('span', null, 'Latest result'), h('span')),
        O.TESTS.map((tc) => {
          const t = latest[tc.id];
          return h('div', { class: 'row tc-4' },
            h('span', null, h('strong', null, tc.id), h('small', null, tc.covers)),
            h('details', null, h('summary', null, tc.title),
              h('p', { class: 'small-text' }, h('b', null, 'Steps: '), tc.steps), h('p', { class: 'small-text' }, h('b', null, 'Expected: '), tc.expected),
              h('a', { class: 'link small-text', href: tc.route }, 'Go to the feature →')),
            h('span', null, UI.pill(t ? t.result : 'Not run', resTone[t ? t.result : 'Not run']), t && h('small', null, `${t.tester} · ${t.browser} · ${UI.ago(t.at)}`), t && t.note && h('small', { class: 'note-line' }, t.note)),
            h('span', { class: 'r' }, UI.btn('Record', { kind: 'ghost', onclick: () => openRecord(tc) })));
        })));
  }

  /* ====================================================================
   * Admin → Security & audit
   * ==================================================================== */
  V.securityTab = function () {
    const P = S.policy;
    const policy = [
      ['Authentication', 'Protected pages and data functions refuse any request without a signed-in, active user.'],
      ['Password storage', P.hashing() + ' — plain passwords are never saved.'],
      ['Brute-force lockout', `${P.MAX_FAILS} wrong passwords lock that username for ${P.LOCK_MS / 1000} seconds.`],
      ['Idle sign-out', `Sessions end after ${P.IDLE_MS / 60000} minutes without activity.`],
      ['Authorization', 'Role permissions are checked on screens and again in every data function.'],
      ['Integrity', 'Balances are derived from movements; orders get unique references; invalid input is rejected.'],
      ['Accountability', 'Movements, status changes and administrative actions record who and when (log below).'],
    ];
    const q = h('input', { type: 'search', placeholder: 'Filter by user or action', 'aria-label': 'Filter audit log' });
    const body = h('div', { class: 'rows' });
    const draw = () => {
      const nq = q.value.trim().toLowerCase();
      const rows = S.audit().slice().reverse().filter((a) => !nq || `${a.username} ${a.action} ${a.detail}`.toLowerCase().includes(nq)).slice(0, 150);
      body.replaceChildren(h('div', { class: 'row head aud-4' }, h('span', null, 'When'), h('span', null, 'Who'), h('span', null, 'Action'), h('span', { class: 'hide-sm' }, 'Detail')),
        ...(rows.length ? rows.map((a) => h('div', { class: 'row aud-4' },
          h('span', { class: 'muted small-text' }, UI.dateTime(a.at)), h('span', null, a.username || '—'),
          h('span', null, UI.pill(a.action, /fail|locked|blocked|timeout/.test(a.action) ? 'bad' : /login\.success|logout/.test(a.action) ? 'info' : 'mute')),
          h('span', { class: 'hide-sm muted small-text' }, a.detail))) : [UI.empty('No matching events')]));
    };
    q.addEventListener('input', draw); draw();
    return h('div', null,
      h('section', { class: 'panel flat' }, h('h2', null, 'Security functions'),
        h('div', { class: 'rows' }, policy.map(([k, v]) => h('div', { class: 'row pol-2' }, h('strong', null, k), h('span', { class: 'muted' }, v))))),
      h('p', { class: 'note' }, 'This is a browser prototype: the checks run in the browser, so they protect against everyday mistakes and curious users, not a determined attacker with developer tools. A hosted version needs the same rules enforced on a server.'),
      h('section', { class: 'panel flat' }, h('div', { class: 'panel-head' }, h('h2', null, 'Audit log'), h('span', { class: 'count' }, `${S.audit().length} events`)),
        h('div', { class: 'filters' }, h('div', { class: 'search' }, UI.icon('search', 16), q)), body));
  };

  /* ====================================================================
   * Admin → Database
   * ==================================================================== */
  V.databaseTab = function () {
    const eng = S.engine();
    const viewer = h('div', { class: 'db-viewer' });
    const counts = {};
    const countCells = {};
    const results = h('div', { class: 'quick-out' });

    async function show(name) {
      viewer.replaceChildren(h('p', { class: 'muted' }, 'Loading ' + name + '…'));
      let rows = [];
      try { rows = await O.db.getAll(name); } catch (e) { viewer.replaceChildren(h('p', { class: 'form-error' }, String(e.message || e))); return; }
      const shown = rows.slice(0, 100);
      const cols = [...new Set(shown.flatMap((r) => Object.keys(r)))];
      const cell = (k, v) => {
        if (k === 'pw' && v && typeof v === 'object') return `${v.algo} · hash hidden`;
        if (v && typeof v === 'object') { const s = JSON.stringify(v); return s.length > 70 ? s.slice(0, 70) + '…' : s; }
        const s = String(v == null ? '' : v);
        return s.length > 60 ? s.slice(0, 60) + '…' : s;
      };
      viewer.replaceChildren(
        h('div', { class: 'panel-head' }, h('h3', null, h('code', null, name)), h('span', { class: 'count' }, `${rows.length} row${rows.length === 1 ? '' : 's'}${rows.length > 100 ? ' · first 100 shown' : ''}`)),
        rows.length ? h('div', { class: 'dbscroll' }, h('table', { class: 'dbtable' },
          h('thead', null, h('tr', null, cols.map((c) => h('th', null, c)))),
          h('tbody', null, shown.map((r) => h('tr', null, cols.map((c) => h('td', { title: typeof r[c] === 'object' ? '' : String(r[c] == null ? '' : r[c]) }, cell(c, r[c])))))))) : UI.empty('This table is empty'));
      viewer.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    const tableRows = O.SCHEMA.map((s) => {
      const c = h('span', { class: 'r qty' }, '…');
      countCells[s.table] = c;
      return h('div', { class: 'row db-4' },
        h('span', null, h('strong', null, h('code', null, s.table)), h('small', null, s.entity)),
        h('span', { class: 'hide-sm small-text muted' }, s.fields), c,
        h('span', { class: 'r' }, UI.btn('View rows', { kind: 'ghost', onclick: () => show(s.table) })));
    });
    if (eng === 'indexeddb') {
      O.db.counts().then((c) => { Object.assign(counts, c); Object.entries(c).forEach(([k, v]) => { if (countCells[k]) countCells[k].textContent = UI.num(v); }); });
    } else Object.values(countCells).forEach((c) => { c.textContent = '—'; });

    return h('div', null,
      h('section', { class: 'panel flat' },
        h('div', { class: 'stats three' },
          h('div', { class: 'stat' }, h('span', null, 'Engine'), h('b', null, eng === 'indexeddb' ? 'IndexedDB' : 'localStorage'), h('small', null, eng === 'indexeddb' ? 'Real indexed, transactional database' : 'Fallback — IndexedDB unavailable')),
          h('div', { class: 'stat' }, h('span', null, 'Database'), h('b', null, O.db.NAME), h('small', null, `version ${O.db.VERSION} · ${Object.keys(O.db.STORES).length} tables`)),
          h('div', { class: 'stat' }, h('span', null, 'Status'), h('b', null, S.storageOk() ? 'Saving' : 'Error'), h('small', null, S.storageOk() ? 'Every change is one atomic transaction' : S.lastError()))),
        h('p', { class: 'note top' }, 'Where is it? In your browser profile. Press F12 → Application → IndexedDB → orbit_db to see the same tables. Unique indexes (username, order reference) are enforced by the database itself. This stays on this device; a shared multi-user database needs a hosted service (SRS AD-007).')),
      h('section', { class: 'panel' }, h('h2', null, 'Tables'),
        h('div', { class: 'rows' }, h('div', { class: 'row head db-4' }, h('span', null, 'Table · SRS entity'), h('span', { class: 'hide-sm' }, 'Fields'), h('span', { class: 'r' }, 'Rows'), h('span')), tableRows),
        h('p', { class: 'note' }, O.SCHEMA_NOTE)),
      viewer.children.length ? null : null,
      h('section', { class: 'panel' }, h('h2', null, 'Relationships'),
        h('div', { class: 'rows' }, O.SCHEMA.filter((s) => s.fks).map((s) => h('div', { class: 'row pol-2' }, h('code', null, s.table), h('span', { class: 'muted' }, s.fks))))),
      h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h2', null, 'Integrity check'), UI.btn('Run check', { icon: 'shield', kind: 'primary', onclick: () => { results.replaceChildren(checkList(S.integrity())); } })),
        h('p', { class: 'muted' }, 'Verifies the SRS §6.3 rules against the saved data: valid links, no stored quantities, unique references, approved statuses, and who/when on every record.'), results),
      viewer);
  };
})();
