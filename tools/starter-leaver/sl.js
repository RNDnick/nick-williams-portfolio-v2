(function () {
  'use strict';

  var STORAGE_KEY = 'nw-starter-leaver-v1';

  /* ------------------------------------------------------------------
     What can be ticked. Each task is [text, day offset, kind].
     Offsets are days from the start date (starters) or last working day
     (leavers); negative means before. Kind: a = access (what a sensitive
     exit does first), k = kit to hand over or collect, x = everything else.
     ------------------------------------------------------------------ */
  var GROUPS = [
    { id: 'identity', name: 'Accounts and email' },
    { id: 'devices', name: 'Devices and kit' },
    { id: 'comms', name: 'Communication' },
    { id: 'apps', name: 'Business apps' },
    { id: 'infra', name: 'Files, network and cloud' },
    { id: 'people', name: 'People and admin' }
  ];

  var SYSTEMS = [
    { id: 'm365', group: 'identity', name: 'Microsoft 365 / Entra ID', hint: 'Email, Teams, OneDrive',
      starter: [
        ['Create the user account and assign a licence', -5, 'a'],
        ['Add to the right groups, Teams and shared mailboxes', -3, 'a'],
        ['Share the temporary password securely and set up MFA at first sign-in', 0, 'a'],
        ['Check they can sign in and send and receive email', 0, 'x']
      ],
      leaver: [
        ['Block sign-in and reset the password', 0, 'a'],
        ['Revoke active sessions and remove MFA methods and registered devices', 0, 'a'],
        ['Set an out-of-office and give their manager access to the mailbox', 0, 'x'],
        ['Remove from groups, Teams and shared mailboxes', 1, 'a'],
        ['Move their OneDrive files to their manager', 7, 'x'],
        ['Convert the mailbox to shared if it is still needed, then remove the licence', 14, 'x'],
        ['Delete the account once your retention period ends (90 days is common)', 90, 'x']
      ] },
    { id: 'gws', group: 'identity', name: 'Google Workspace', hint: 'Gmail, Drive, Calendar',
      starter: [
        ['Create the user and assign a licence', -5, 'a'],
        ['Add to the right groups and shared drives', -3, 'a'],
        ['Share the temporary password securely and set up 2-step verification', 0, 'a'],
        ['Check they can sign in and send and receive email', 0, 'x']
      ],
      leaver: [
        ['Suspend the user, reset the password and sign them out everywhere', 0, 'a'],
        ['Set an out-of-office or delegate the mailbox to their manager', 0, 'x'],
        ['Remove from groups and shared drives', 1, 'a'],
        ['Transfer their Drive and Calendar data with the admin data transfer tool', 7, 'x'],
        ['Remove the licence', 14, 'x'],
        ['Delete the user once your retention period ends (90 days is common)', 90, 'x']
      ] },
    { id: 'ad', group: 'identity', name: 'Active Directory', hint: 'On-site Windows domain',
      starter: [
        ['Create the account in the right OU', -5, 'a'],
        ['Add to security groups for their role', -3, 'a'],
        ['Create the home drive and map the shares they need', -2, 'x'],
        ['Set a temporary password and force a change at first sign-in', 0, 'a']
      ],
      leaver: [
        ['Disable the account and reset the password', 0, 'a'],
        ['Remove from security groups, noting which they had', 0, 'a'],
        ['Move the account to the disabled users OU', 1, 'x'],
        ['Archive or hand over the home drive', 7, 'x'],
        ['Delete the account once your retention period ends (90 days is common)', 90, 'x']
      ] },
    { id: 'lists', group: 'identity', name: 'Mailing lists and shared inboxes', hint: 'info@, sales@, all-staff',
      starter: [['Add to the mailing lists and shared inboxes they need', -3, 'a']],
      leaver: [
        ['Remove from mailing lists and shared inboxes', 0, 'a'],
        ['Check nothing still sends to their address, such as forms or alerts', 7, 'x']
      ] },
    { id: 'pwm', group: 'identity', name: 'Password manager', hint: '1Password, Bitwarden and similar',
      starter: [
        ['Invite them and add to the vaults for their role', -2, 'a'],
        ['Make sure they have set up MFA on it', 0, 'a']
      ],
      leaver: [
        ['Remove from the password manager', 0, 'a'],
        ['Change the shared passwords they could see', 1, 'a']
      ] },

    { id: 'laptop', group: 'devices', name: 'Laptop or desktop', hint: 'Including build and enrolment',
      starter: [
        ['Order or reserve the machine', -10, 'k'],
        ['Build or image it, enrol it in device management and check encryption is on', -3, 'k'],
        ['Record it in the asset register with its serial number', -1, 'k'],
        ['Hand it over and get a signature for it', 0, 'k']
      ],
      leaver: [
        ['Collect the machine, charger and bag', 0, 'k'],
        ['Record the return in the asset register', 0, 'k'],
        ['Copy off anything the business needs, then wipe or reimage it', 7, 'k'],
        ['Remove it from device management and back-up tools', 7, 'a'],
        ['Reissue or dispose of it', 14, 'k']
      ] },
    { id: 'phone', group: 'devices', name: 'Mobile phone or tablet', hint: 'Handset, SIM and number',
      starter: [
        ['Order the handset and SIM', -7, 'k'],
        ['Enrol it in device management and set a PIN policy', -1, 'k'],
        ['Hand it over and get a signature for it', 0, 'k']
      ],
      leaver: [
        ['Collect the handset and accessories', 0, 'k'],
        ['Remote wipe it once any data you need is safe', 1, 'a'],
        ['Remove it from device management', 1, 'a'],
        ['Ask the network to bar or reassign the SIM, and decide what happens to the number', 1, 'x']
      ] },
    { id: 'kit', group: 'devices', name: 'Monitor, headset and other kit', hint: 'Anything handed out',
      starter: [
        ['Set out the monitor, dock, keyboard and headset at their desk', -1, 'k'],
        ['Record each item in the asset register', 0, 'k']
      ],
      leaver: [
        ['Collect the monitor, dock, headset and any other kit', 0, 'k'],
        ['Update the asset register', 0, 'k']
      ] },
    { id: 'fob', group: 'devices', name: 'Door fob, keys and parking', hint: 'Building access',
      starter: [
        ['Order the fob or keys', -5, 'k'],
        ['Issue them and record who has what', 0, 'k']
      ],
      leaver: [
        ['Deactivate the fob and any alarm code', 0, 'a'],
        ['Collect keys, fob and parking permit', 0, 'k'],
        ['Change any shared code or lock they knew', 7, 'a']
      ] },
    { id: 'cards', group: 'devices', name: 'Company card and expenses', hint: 'Cards, fuel cards, expenses app',
      starter: [['Request the card or expenses access, with the limit agreed', -5, 'x']],
      leaver: [
        ['Cancel the company and fuel cards', 0, 'a'],
        ['Collect their last expense claims', 0, 'x'],
        ['Remove expenses system access', 1, 'a']
      ] },

    { id: 'chat', group: 'comms', name: 'Slack, Teams or other chat', hint: 'Channels and workspaces',
      starter: [['Invite them and add to the channels for their role', -1, 'a']],
      leaver: [
        ['Deactivate the account', 0, 'a'],
        ['Give their channels and integrations a new owner', 1, 'x']
      ] },
    { id: 'video', group: 'comms', name: 'Zoom or meeting licence', hint: 'Video calls and recordings',
      starter: [['Assign a licence', -1, 'a']],
      leaver: [
        ['Remove the licence', 0, 'a'],
        ['Save any recordings or recurring meetings the team still needs', 7, 'x']
      ] },
    { id: 'voip', group: 'comms', name: 'Desk phone or VoIP extension', hint: 'Extension and voicemail',
      starter: [['Create the extension and voicemail, and test inbound and outbound calls', -3, 'x']],
      leaver: [
        ['Divert their number to their manager', 0, 'x'],
        ['Remove the extension and voicemail', 14, 'a']
      ] },
    { id: 'site', group: 'comms', name: 'Website and social media', hint: 'CMS, analytics, shared accounts',
      starter: [['Give editor access to the website and social accounts they need', -2, 'a']],
      leaver: [
        ['Remove from the website, analytics and ad accounts', 0, 'a'],
        ['Change shared social media passwords if they knew them', 0, 'a']
      ] },

    { id: 'crm', group: 'apps', name: 'CRM', hint: 'HubSpot, Salesforce and similar',
      starter: [['Create the user and give them the right role', -3, 'a']],
      leaver: [
        ['Deactivate the user', 0, 'a'],
        ['Reassign their contacts, deals and open tasks', 0, 'x']
      ] },
    { id: 'finance', group: 'apps', name: 'Accounting and payments', hint: 'Xero, QuickBooks, online banking',
      starter: [['Give the minimum role they need, and agree any approval limits', -3, 'a']],
      leaver: [
        ['Remove access and any payment approval rights', 0, 'a'],
        ['Update bank mandates or signatories if they had them', 7, 'a']
      ] },
    { id: 'hrsys', group: 'apps', name: 'HR and payroll system', hint: 'Self-service and manager access',
      starter: [['Create their self-service login', -2, 'a']],
      leaver: [['Remove any manager or admin rights, and end their self-service login on the last day', 0, 'a']] },
    { id: 'projects', group: 'apps', name: 'Project and ticketing tools', hint: 'Jira, Asana, Trello',
      starter: [['Invite them to the projects and boards for their role', -2, 'a']],
      leaver: [
        ['Deactivate the user', 0, 'a'],
        ['Reassign their open tickets and tasks', 0, 'x']
      ] },
    { id: 'dev', group: 'apps', name: 'Source control and CI', hint: 'GitHub, GitLab, pipelines',
      starter: [
        ['Invite them to the organisation and the right teams', -2, 'a'],
        ['Ask them to add an SSH or signing key and turn on MFA', 0, 'a']
      ],
      leaver: [
        ['Remove from the organisation and teams', 0, 'a'],
        ['Revoke their personal access tokens, SSH keys and deploy keys', 0, 'a'],
        ['Rotate any secrets or pipeline credentials they could see', 1, 'a']
      ] },
    { id: 'licences', group: 'apps', name: 'Other software licences', hint: 'Adobe, design, specialist tools',
      starter: [['Assign the licences they need', -3, 'a']],
      leaver: [['Reclaim the licences and update the licence list', 7, 'x']] },

    { id: 'vpn', group: 'infra', name: 'VPN and remote access', hint: 'Profiles and certificates',
      starter: [
        ['Create their profile or certificate', -3, 'a'],
        ['Test it from outside the office', 0, 'x']
      ],
      leaver: [['Disable the account and revoke their certificate', 0, 'a']] },
    { id: 'files', group: 'infra', name: 'File shares and shared drives', hint: 'SharePoint, Drive, NAS',
      starter: [['Give access to the folders their role needs, and no more', -3, 'a']],
      leaver: [
        ['Remove their access to shared folders', 0, 'a'],
        ['Move ownership of files they own to their manager', 7, 'x'],
        ['Check for sharing links they created to people outside the business', 7, 'a']
      ] },
    { id: 'cloud', group: 'infra', name: 'Cloud consoles', hint: 'AWS, Azure, Google Cloud',
      starter: [['Create their user with least privilege and MFA turned on', -3, 'a']],
      leaver: [
        ['Disable console access and delete their access keys', 0, 'a'],
        ['Rotate any shared or root credentials they could use', 1, 'a'],
        ['Look through the last 30 days of activity for anything unexpected', 7, 'x']
      ] },
    { id: 'wifi', group: 'infra', name: 'Wi-Fi and network access', hint: 'Staff Wi-Fi and device registration',
      starter: [['Issue their Wi-Fi credentials or certificate', -1, 'a']],
      leaver: [
        ['Remove their registered devices and credentials', 0, 'a'],
        ['Change the shared Wi-Fi key if they knew it', 7, 'a']
      ] },
    { id: 'admin', group: 'infra', name: 'Admin and shared logins', hint: 'Router, DNS, domain registrar, hosting',
      starter: [['Share admin logins only where needed, and record who has them', -1, 'a']],
      leaver: [['Change the passwords for any admin or shared logins they knew', 0, 'a']] },

    { id: 'hradmin', group: 'people', name: 'HR and payroll admin', hint: 'Contract, pay, pension',
      starter: [
        ['Check their right to work and keep a copy, before they start', -7, 'x'],
        ['Send the contract and get it signed', -7, 'x'],
        ['Collect bank details, National Insurance number and their P45 or starter checklist', -5, 'x'],
        ['Get an emergency contact', -5, 'x'],
        ['Add them to payroll and tell the pension scheme', -2, 'x']
      ],
      leaver: [
        ['Confirm the last day and notice terms in writing', -7, 'x'],
        ['Work out final pay, including holiday owed', -3, 'x'],
        ['Hold the exit conversation and collect all company property', 0, 'x'],
        ['Take them off the rota and payroll after final pay, and issue their P45', 0, 'x'],
        ['Tell the pension scheme, and update the org chart, website and email signatures', 1, 'x']
      ] },
    { id: 'induction', group: 'people', name: 'Induction and handover', hint: 'First week, or what gets passed on',
      starter: [
        ['Plan day one and the first week, and tell the team they are joining', -5, 'x'],
        ['Pick a buddy', -3, 'x'],
        ['Run the health and safety and fire briefing, and a display screen assessment if they work at a desk', 0, 'x'],
        ['Book check-ins at the end of week one and month one', 0, 'x']
      ],
      leaver: [
        ['List what they own and who takes each thing over', -7, 'x'],
        ['Talk through live work with whoever takes over', -2, 'x'],
        ['Tell customers and suppliers who their new contact is', 0, 'x']
      ] }
  ];

  var PRESETS = {
    office: ['m365', 'lists', 'pwm', 'laptop', 'kit', 'fob', 'chat', 'files', 'hradmin', 'induction'],
    field: ['m365', 'pwm', 'phone', 'fob', 'cards', 'crm', 'hradmin', 'induction'],
    dev: ['m365', 'pwm', 'laptop', 'kit', 'chat', 'projects', 'dev', 'cloud', 'vpn', 'files', 'admin', 'hradmin', 'induction']
  };

  /* ------------------------------------------------------------------ */

  function $(id) { return document.getElementById(id); }

  function h(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (attrs[k] === true) node.setAttribute(k, '');
        else if (attrs[k] !== false && attrs[k] != null) node.setAttribute(k, attrs[k]);
      });
    }
    (kids || []).forEach(function (kid) {
      if (kid == null) return;
      node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    });
    return node;
  }

  function iso(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function parse(s) {
    var p = s.split('-');
    return new Date(+p[0], +p[1] - 1, +p[2]);
  }
  function today() { return iso(new Date()); }
  function addDays(s, n) {
    var d = parse(s);
    d.setDate(d.getDate() + n);
    return iso(d);
  }
  function diffDays(a, b) { // a - b in whole days
    return Math.round((parse(a) - parse(b)) / 86400000);
  }
  function longDate(s) {
    return parse(s).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  function shortDate(s) {
    return parse(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }
  function newId() { return 'c-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }

  var EXAMPLE = /[?&]example\b/.test(location.search);

  /* ---------- storage ---------- */
  var lists = [];
  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if (data && Array.isArray(data.lists)) lists = data.lists;
    } catch (e) { lists = []; }
  }
  function save() {
    if (EXAMPLE) return;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ v: 1, lists: lists })); } catch (e) {}
  }

  /* ---------- views ---------- */
  var views = { home: $('view-home'), build: $('view-build'), check: $('view-check') };
  var current = null; // the checklist being viewed

  function show(name) {
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== name; });
    window.scrollTo(0, 0);
  }

  /* ---------- progress helpers ---------- */
  function stats(list) {
    var t = today(), done = 0, overdue = 0, dueToday = 0;
    list.tasks.forEach(function (task) {
      if (task.done) { done++; return; }
      if (task.due < t) overdue++;
      else if (task.due === t) dueToday++;
    });
    return { total: list.tasks.length, done: done, overdue: overdue, dueToday: dueToday };
  }

  /* ---------- home ---------- */
  function renderHome() {
    var box = $('saved-list');
    box.textContent = '';
    $('saved-empty').hidden = lists.length > 0;
    var sorted = lists.slice().sort(function (a, b) {
      var sa = stats(a), sb = stats(b);
      var da = sa.done === sa.total ? 1 : 0, db = sb.done === sb.total ? 1 : 0;
      if (da !== db) return da - db;
      return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
    });
    sorted.forEach(function (list) {
      var s = stats(list);
      var pct = s.total ? Math.round(s.done / s.total * 100) : 0;
      var status;
      if (s.total && s.done === s.total) status = h('span', { class: 'sl-badge ok', text: 'All done' });
      else if (s.overdue) status = h('span', { class: 'sl-badge bad', text: plural(s.overdue, 'task', 'tasks') + ' overdue' });
      else if (s.dueToday) status = h('span', { class: 'sl-badge warn', text: plural(s.dueToday, 'task', 'tasks') + ' due today' });
      else status = h('span', { class: 'sl-badge neutral', text: 'On track' });

      var btn = h('button', { type: 'button', class: 'sl-saved-item' }, [
        h('span', { class: 'sl-kind ' + list.mode, text: list.mode === 'starter' ? 'Starter' : 'Leaver' }),
        h('span', { class: 'sl-saved-main' }, [
          h('strong', { text: list.name }),
          h('small', { text: (list.mode === 'starter' ? 'Starts ' : 'Last day ') + shortDate(list.date) + (list.role ? ' · ' + list.role : '') })
        ]),
        h('span', { class: 'sl-saved-prog' }, [
          h('span', { class: 'sl-saved-count', text: s.done + ' of ' + s.total + ' done' }),
          h('span', { class: 'sl-progress small' }, [h('span', { class: 'sl-progress-bar', style: 'width:' + pct + '%' })])
        ]),
        status
      ]);
      btn.addEventListener('click', function () { openList(list.id); });
      box.appendChild(btn);
    });
  }

  /* ---------- builder ---------- */
  var mode = 'starter';

  function renderSystems() {
    var wrap = $('systems');
    var selected = {};
    wrap.querySelectorAll('input:checked').forEach(function (i) { selected[i.value] = true; });
    wrap.textContent = '';
    GROUPS.forEach(function (g) {
      var items = SYSTEMS.filter(function (s) { return s.group === g.id; });
      var grid = h('div', { class: 'sl-sys-grid' });
      items.forEach(function (s) {
        var input = h('input', { type: 'checkbox', value: s.id, checked: !!selected[s.id] });
        input.addEventListener('change', updateCount);
        grid.appendChild(h('label', { class: 'sl-sys' }, [
          input,
          h('span', null, [h('strong', { text: s.name }), h('small', { text: s.hint })])
        ]));
      });
      wrap.appendChild(h('div', { class: 'sl-sys-group' }, [h('h3', { text: g.name }), grid]));
    });
    updateCount();
  }

  function selectedIds() {
    return Array.prototype.map.call($('systems').querySelectorAll('input:checked'), function (i) { return i.value; });
  }

  function setSelection(ids) {
    $('systems').querySelectorAll('input').forEach(function (i) { i.checked = ids.indexOf(i.value) !== -1; });
    updateCount();
  }

  function updateCount() {
    var ids = selectedIds(), n = 0;
    SYSTEMS.forEach(function (s) { if (ids.indexOf(s.id) !== -1) n += s[mode].length; });
    $('build-count').textContent = ids.length
      ? plural(ids.length, 'system', 'systems') + ' selected, ' + plural(n, 'task', 'tasks')
      : 'Pick at least one system, or add your own tasks below';
  }

  function setMode(m) {
    mode = m;
    document.querySelectorAll('.sl-seg-btn').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === m);
      b.setAttribute('aria-pressed', b.getAttribute('data-mode') === m ? 'true' : 'false');
    });
    $('build-title').textContent = m === 'starter' ? 'New starter checklist' : 'New leaver checklist';
    $('f-date-label').textContent = m === 'starter' ? 'Start date' : 'Last working day';
    $('sensitive-wrap').hidden = m !== 'leaver';
    $('build-btn').textContent = m === 'starter' ? 'Build starter checklist' : 'Build leaver checklist';
    updateCount();
  }

  function nextWeekday(from, dow) { // dow: 1 = Monday ... 5 = Friday
    var d = parse(from);
    do { d.setDate(d.getDate() + 1); } while (d.getDay() !== dow);
    return iso(d);
  }

  function openBuilder(m) {
    $('build-form').reset();
    renderSystems();
    setMode(m);
    $('f-date').value = m === 'starter' ? nextWeekday(today(), 1) : nextWeekday(addDays(today(), 7), 5);
    setSelection(PRESETS.office);
    show('build');
    $('f-name').focus();
  }

  // A task that would fall on a weekend moves to the nearest working day on the safe side:
  // earlier for things that must happen before the date, later for things that follow it.
  function dueFor(date, off) {
    var due = addDays(date, off);
    if (off === 0) return due;
    var dow = parse(due).getDay();
    if (dow === 6) return addDays(due, off < 0 ? -1 : 2);
    if (dow === 0) return addDays(due, off < 0 ? -2 : 1);
    return due;
  }

  function buildTasks(m, ids, extra, date, sensitive) {
    var tasks = [], n = 0;
    SYSTEMS.forEach(function (s) {
      if (ids.indexOf(s.id) === -1) return;
      s[m].forEach(function (t) {
        var off = t[1], first = false;
        if (m === 'leaver' && sensitive && t[2] === 'a') { first = true; if (off > 0) off = 0; }
        tasks.push({ id: 't' + (n++), text: t[0], due: dueFor(date, off), system: s.name, done: false, doneOn: '', note: '', first: first });
      });
    });
    extra.forEach(function (line) {
      tasks.push({ id: 't' + (n++), text: line, due: date, system: 'Extra', done: false, doneOn: '', note: '', first: false });
    });
    return tasks;
  }

  function parseExtra(text) {
    return text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
  }

  /* ---------- checklist view ---------- */
  function openList(id) {
    current = lists.filter(function (l) { return l.id === id; })[0];
    if (!current) return;
    $('add-date').value = current.date;
    renderSheet();
    show('check');
  }

  function relLabel(list, due) {
    var n = diffDays(due, list.date);
    if (list.mode === 'starter') {
      if (n === 0) return 'Start day';
      return n < 0 ? plural(-n, 'day', 'days') + ' before they start' : plural(n, 'day', 'days') + ' after they start';
    }
    if (n === 0) return list.sensitive ? 'The day, straight away' : 'Last working day';
    return n < 0 ? plural(-n, 'day', 'days') + ' before their last day' : plural(n, 'day', 'days') + ' after they leave';
  }

  function renderSheet() {
    var list = current;
    var isStarter = list.mode === 'starter';
    var kind = $('sheet-kind');
    kind.textContent = isStarter ? 'Starter' : (list.sensitive ? 'Leaver · sensitive exit' : 'Leaver');
    kind.className = 'sl-kind ' + list.mode;
    $('sheet-name').textContent = list.name;
    var meta = [(isStarter ? 'Starts ' : 'Last working day ') + longDate(list.date)];
    if (list.role) meta.push(list.role);
    if (list.manager) meta.push('Manager: ' + list.manager);
    $('sheet-meta').textContent = meta.join(' · ');

    var banner = $('sheet-banner');
    banner.hidden = false;
    if (isStarter) banner.textContent = 'Set accounts up before day one so they can work from the first morning, and give each person only the access their role needs.';
    else if (list.sensitive) banner.textContent = 'Sensitive exit: do the tasks marked "Do first" at the same moment as the conversation, not after it. Disable accounts before deleting anything, so nothing is lost while you check.';
    else banner.textContent = 'Disable accounts first and delete them only when your retention period ends, so nothing is lost if you find something still depends on them.';

    var tasks = list.tasks.slice().sort(function (a, b) {
      if (a.due !== b.due) return a.due < b.due ? -1 : 1;
      return (b.first ? 1 : 0) - (a.first ? 1 : 0);
    });

    var body = $('sheet-body');
    body.textContent = '';
    var t = today(), groupDate = null, groupEl = null;
    tasks.forEach(function (task) {
      if (task.due !== groupDate) {
        groupDate = task.due;
        var inDate = tasks.filter(function (x) { return x.due === task.due; });
        var open = inDate.filter(function (x) { return !x.done; }).length;
        var flag = null;
        if (open && task.due < t) flag = h('span', { class: 'sl-badge bad', text: 'Overdue' });
        else if (open && task.due === t) flag = h('span', { class: 'sl-badge warn', text: 'Today' });
        else if (!open) flag = h('span', { class: 'sl-badge ok', text: 'Done' });
        groupEl = h('section', { class: 'sl-day' }, [
          h('header', { class: 'sl-day-head' }, [
            h('div', null, [h('h3', { text: longDate(task.due) }), h('p', { text: relLabel(list, task.due) })]),
            h('div', { class: 'sl-day-flags' }, [flag, h('span', { class: 'sl-day-count', text: (inDate.length - open) + '/' + inDate.length })])
          ])
        ]);
        groupEl.appendChild(h('ul', { class: 'sl-tasks' }));
        body.appendChild(groupEl);
      }
      groupEl.lastChild.appendChild(taskRow(task));
    });

    updateProgress();
  }

  function taskRow(task) {
    var cb = h('input', { type: 'checkbox', checked: task.done });
    cb.addEventListener('change', function () {
      task.done = cb.checked;
      task.doneOn = cb.checked ? today() : '';
      save();
      renderSheet();
    });

    var top = h('label', { class: 'sl-task-main' }, [
      cb,
      h('span', { class: 'sl-task-text' }, [
        task.first ? h('span', { class: 'sl-first', text: 'Do first' }) : null,
        document.createTextNode(task.text)
      ])
    ]);

    var meta = h('div', { class: 'sl-task-meta' }, [
      h('span', { class: 'sl-sys-tag', text: task.system }),
      task.done && task.doneOn ? h('span', { class: 'sl-done-on', text: 'Done ' + shortDate(task.doneOn) }) : null
    ]);

    var noteBtn = h('button', { type: 'button', class: 'sl-link no-print', text: task.note ? 'Edit note' : 'Add note' });
    var delBtn = h('button', { type: 'button', class: 'sl-link sl-link-danger no-print', 'aria-label': 'Remove this task', text: 'Remove' });
    meta.appendChild(noteBtn);
    meta.appendChild(delBtn);

    var li = h('li', { class: 'sl-task' + (task.done ? ' is-done' : '') }, [top, meta]);
    if (task.note) li.appendChild(h('p', { class: 'sl-task-note', text: task.note }));

    noteBtn.addEventListener('click', function () {
      if (li.querySelector('.sl-note-input')) return;
      var existing = li.querySelector('.sl-task-note');
      if (existing) existing.remove();
      var input = h('input', { type: 'text', class: 'sl-note-input no-print', placeholder: 'Ticket number, who did it, anything worth recording', value: task.note });
      var commit = function () {
        task.note = input.value.trim();
        save();
        renderSheet();
      };
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        if (e.key === 'Escape') renderSheet();
      });
      input.addEventListener('blur', commit);
      li.appendChild(input);
      input.focus();
    });

    delBtn.addEventListener('click', function () {
      current.tasks = current.tasks.filter(function (x) { return x !== task; });
      save();
      renderSheet();
    });
    return li;
  }

  function updateProgress() {
    var s = stats(current);
    var pct = s.total ? Math.round(s.done / s.total * 100) : 0;
    $('progress-text').textContent = s.done + ' of ' + s.total + ' done';
    $('progress-bar').style.width = pct + '%';
    var alert = $('progress-alert');
    if (s.total && s.done === s.total) { alert.hidden = false; alert.className = 'sl-alert ok'; alert.textContent = 'Everything is done. Print it for the file.'; }
    else if (s.overdue) { alert.hidden = false; alert.className = 'sl-alert bad'; alert.textContent = plural(s.overdue, 'task is', 'tasks are') + ' overdue'; }
    else if (s.dueToday) { alert.hidden = false; alert.className = 'sl-alert warn'; alert.textContent = plural(s.dueToday, 'task is', 'tasks are') + ' due today'; }
    else alert.hidden = true;
  }

  /* ---------- output ---------- */
  function buildText() {
    var list = current;
    var lines = [];
    lines.push((list.mode === 'starter' ? 'STARTER CHECKLIST' : 'LEAVER CHECKLIST' + (list.sensitive ? ' (SENSITIVE EXIT)' : '')) + ': ' + list.name + (list.role ? ' (' + list.role + ')' : ''));
    lines.push((list.mode === 'starter' ? 'Start date: ' : 'Last working day: ') + longDate(list.date) + (list.manager ? ' | Manager: ' + list.manager : ''));
    var s = stats(list);
    lines.push(s.done + ' of ' + s.total + ' done');
    var date = null;
    list.tasks.slice().sort(function (a, b) {
      if (a.due !== b.due) return a.due < b.due ? -1 : 1;
      return (b.first ? 1 : 0) - (a.first ? 1 : 0);
    }).forEach(function (task) {
      if (task.due !== date) {
        date = task.due;
        lines.push('');
        lines.push(longDate(date) + ' - ' + relLabel(list, date));
      }
      lines.push((task.done ? '[x] ' : '[ ] ') + (task.first ? 'DO FIRST: ' : '') + task.text + ' (' + task.system + ')' + (task.note ? ' - ' + task.note : ''));
    });
    return lines.join('\n');
  }

  function csvCell(v) {
    v = String(v == null ? '' : v);
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  function buildCsv() {
    var rows = [['Due', 'Task', 'System', 'Status', 'Done on', 'Note']];
    current.tasks.slice().sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; }).forEach(function (t) {
      rows.push([t.due, t.text, t.system, t.done ? 'Done' : 'Open', t.doneOn, t.note]);
    });
    return rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
  }

  /* ---------- events ---------- */
  $('new-starter-btn').addEventListener('click', function () { openBuilder('starter'); });
  $('new-leaver-btn').addEventListener('click', function () { openBuilder('leaver'); });
  $('build-cancel').addEventListener('click', function () { renderHome(); show('home'); });
  $('back-btn').addEventListener('click', function () { renderHome(); show('home'); });

  document.querySelectorAll('.sl-seg-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      setMode(b.getAttribute('data-mode'));
    });
  });

  document.querySelectorAll('[data-preset]').forEach(function (b) {
    b.addEventListener('click', function () {
      var p = b.getAttribute('data-preset');
      if (p === 'all') setSelection(SYSTEMS.map(function (s) { return s.id; }));
      else if (p === 'none') setSelection([]);
      else setSelection(PRESETS[p]);
    });
  });

  $('build-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var name = $('f-name').value.trim();
    var date = $('f-date').value;
    if (!name || !date) return;
    var sensitive = mode === 'leaver' && $('f-sensitive').checked;
    var extra = parseExtra($('f-extra').value);
    var tasks = buildTasks(mode, selectedIds(), extra, date, sensitive);
    if (!tasks.length) { $('build-count').textContent = 'Pick at least one system or add a task first'; return; }
    var list = {
      id: newId(), mode: mode, name: name, role: $('f-role').value.trim(), manager: $('f-manager').value.trim(),
      date: date, sensitive: sensitive, created: today(), tasks: tasks
    };
    lists.push(list);
    save();
    openList(list.id);
  });

  $('add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var text = $('add-text').value.trim();
    var due = $('add-date').value || current.date;
    if (!text) return;
    var n = current.tasks.length + 1;
    var id;
    do { id = 't' + (n++); } while (current.tasks.some(function (t) { return t.id === id; }));
    current.tasks.push({ id: id, text: text, due: due, system: 'Extra', done: false, doneOn: '', note: '', first: false });
    $('add-text').value = '';
    save();
    renderSheet();
  });

  $('print-btn').addEventListener('click', function () { window.print(); });

  $('copy-btn').addEventListener('click', function () {
    var btn = $('copy-btn');
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(buildText()).then(function () {
      var original = btn.textContent;
      btn.textContent = 'Copied';
      setTimeout(function () { btn.textContent = original; }, 1500);
    }).catch(function () {});
  });

  $('csv-btn').addEventListener('click', function () {
    var blob = new Blob(['﻿' + buildCsv()], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = (current.mode === 'starter' ? 'starter' : 'leaver') + '-' + current.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  });

  $('delete-btn').addEventListener('click', function () {
    if (!window.confirm('Delete the checklist for ' + current.name + '? This cannot be undone.')) return;
    lists = lists.filter(function (l) { return l !== current; });
    current = null;
    save();
    renderHome();
    show('home');
  });

  /* ---------- start ---------- */
  // Adding ?example to the address opens a made-up checklist (used for the homepage screenshot).
  // It is not saved, and it only appears when you have no checklists of your own.
  function loadExample() {
    var date = addDays(today(), 3);
    var ids = ['m365', 'laptop', 'phone', 'fob', 'hradmin', 'induction'];
    var list = {
      id: 'example', mode: 'starter', name: 'Alex Morgan', role: 'Support engineer', manager: 'Priya Shah',
      date: date, sensitive: false, created: today(), tasks: buildTasks('starter', ids, [], date, false)
    };
    list.tasks.sort(function (a, b) { return a.due < b.due ? -1 : a.due > b.due ? 1 : 0; });
    var t0 = today(), seenToday = 0;
    list.tasks.forEach(function (t) {
      var leaveOpen = /^Collect bank details/.test(t.text); // one overdue task, so the screenshot shows the warning
      if (leaveOpen) return;
      if (t.due < t0 || (t.due === t0 && seenToday++ < 2)) { t.done = true; t.doneOn = t.due < t0 ? t.due : t0; }
    });
    lists = [list];
    document.body.classList.add('sl-example');
    openList('example');
  }

  load();
  renderSystems();
  setMode('starter');
  renderHome();
  if (EXAMPLE && !lists.length) loadExample();
  else show('home');
})();
