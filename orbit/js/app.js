/* ORBIT — app shell, hash router, idle sign-out */
(function () {
  const O = window.ORBIT, UI = O.ui, S = O.store, V = O.views, h = UI.h;
  const root = document.getElementById('app');

  const NAV = [
    { path: '/', label: 'Overview', icon: 'home', perm: 'summary.view' },
    { path: '/inventory', label: 'Inventory', icon: 'layers', perm: 'inventory.view' },
    { path: '/movements', label: 'Movements', icon: 'swap', perm: 'inventory.view' },
    { path: '/orders', label: 'Orders', icon: 'receipt', perm: 'orders.view' },
    { path: '/admin', label: 'Admin', icon: 'users', perm: 'users.manage' },
    { path: '/project', label: 'Project', icon: 'book', perm: null },
  ];
  const allowed = (n) => !n.perm || S.can(n.perm);

  function pick(parts) {
    const [a, b] = parts;
    if (!a) return S.can('summary.view') ? ['/', 'Overview', V.dashboard] : null;
    if (a === 'inventory') return !S.can('inventory.view') ? ['/inventory', 'Inventory', V.denied] : ['/inventory', 'Inventory', () => (b ? V.item(b) : V.inventory())];
    if (a === 'movements') return !S.can('inventory.view') ? ['/movements', 'Movements', V.denied] : ['/movements', 'Movements', V.movements];
    if (a === 'orders') {
      if (!S.can('orders.view')) return ['/orders', 'Orders', V.denied];
      return ['/orders', 'Orders', () => (b === 'new' ? V.newOrder() : b ? V.order(b) : V.orders())];
    }
    if (a === 'admin') return ['/admin', 'Admin', V.admin];
    if (a === 'project') return ['/project', 'Project', () => V.project(b)];
    return ['/', 'Not found', () => h('div', { class: 'page' }, UI.empty('Page not found'), h('a', { class: 'link', href: '#/' }, 'Go to start'))];
  }

  function brand() {
    return h('a', { class: 'brand', href: '#/' }, UI.logo(30), h('span', null, h('b', null, 'ORBIT'), h('small', null, 'Andrei Cocolumber')));
  }

  O.render = function () {
    const y = window.scrollY;
    const user = S.currentUser();
    if (!user) {
      document.title = 'Sign in · ORBIT';
      if (!root.querySelector('.login')) root.replaceChildren(V.login());   // keep the form while someone is typing
      return;
    }
    const parts = (location.hash.slice(1) || '/').split('/').filter(Boolean);
    const route = pick(parts);
    if (!route) {
      const first = NAV.find((n) => n.path !== '/' && allowed(n));
      location.replace('#' + (first ? first.path : '/project'));
      return;
    }
    const [active, title, build] = route;
    const themeBtn = () => h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Toggle light and dark theme',
      onclick(e) { UI.theme.toggle(); e.currentTarget.replaceChildren(UI.icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon')); } },
      UI.icon(document.documentElement.getAttribute('data-theme') === 'dark' ? 'sun' : 'moon'));
    const signOut = () => h('button', { class: 'icon-btn', type: 'button', 'aria-label': 'Sign out', title: 'Sign out',
      onclick() { S.logout(); location.hash = '#/'; O.render(); } }, UI.icon('out'));
    const nav = h('nav', { class: 'nav', 'aria-label': 'Main' }, NAV.filter(allowed).map((n) =>
      h('a', { href: '#' + n.path, class: n.path === active ? 'on' : '', 'aria-current': n.path === active ? 'page' : null }, UI.icon(n.icon, 20), h('span', null, n.label))));

    document.title = `${title} · ORBIT`;
    root.replaceChildren(h('div', { class: 'shell' },
      h('header', { class: 'topbar' }, brand(), h('div', { class: 'row-actions' }, themeBtn(), signOut())),
      h('aside', { class: 'side' }, brand(), nav,
        h('div', { class: 'user-chip' }, h('div', null, h('b', null, user.name), h('small', null, O.ROLES[user.role])),
          h('div', { class: 'row-actions' }, themeBtn(), signOut()))),
      h('main', { class: 'main', id: 'main' }, S.storageOk() ? null : h('p', { class: 'form-error' }, 'The browser is blocking database storage — changes will be lost when you close this page.'), build())));
    window.scrollTo(0, y);
  };

  /* ---------- idle sign-out (NFR-01) ---------- */
  O.idle = { limit: S.policy.IDLE_MS, last: Date.now() };
  ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((ev) => window.addEventListener(ev, () => { O.idle.last = Date.now(); }, { passive: true }));
  O.idleCheck = function () {
    if (S.currentUser() && Date.now() - O.idle.last > O.idle.limit) {
      S.logout('timeout');
      O.loginNotice = `Signed out after ${Math.round(O.idle.limit / 60000)} minutes of inactivity.`;
      document.querySelectorAll('dialog').forEach((d) => d.close());
      location.hash = '#/';
      O.render();
    }
  };
  setInterval(O.idleCheck, 15000);

  /* ---------- start: open the database first ---------- */
  root.replaceChildren(h('p', { class: 'boot' }, 'Opening database…'));
  S.init().then(() => {
    UI.theme.apply();
    window.addEventListener('hashchange', () => { O.render(); window.scrollTo(0, 0); });
    O.render();
  }).catch((e) => {
    root.replaceChildren(h('p', { class: 'boot' }, 'ORBIT could not start: ' + ((e && e.message) || e)));
  });
})();
