// Website chat widget (not a Claude Code hook). Loaded by index.html after its main script.
// Retrieval runs entirely in the browser: the board's live data plus a few help notes are
// searched and the best matches are quoted back. There is no AI model and no network call.
// Nothing is stored, and all text is inserted with textContent.
(function () {
  'use strict';

  var GREETING = 'Hi I am your IT assistant, how can i help you ?';
  var MAX_LIST = 6;

  /* ----- Knowledge base ----- */
  var NOTES = [
    { source: 'Meeting notice', keys: 'meeting when where room time attendance mandatory wednesday',
      text: 'IT meeting on Wednesday, 30 December at 10:00 am in Room 888. Attendance is mandatory.' },
    { source: 'Help: adding tasks', keys: 'add create new task form',
      text: 'Select "+ Add Task" at the top, fill in the title, assignee and due date, then submit.' },
    { source: 'Help: moving tasks', keys: 'move change status drag drop column',
      text: 'Drag a card to another column, or select "Move" on the card and pick a column.' },
    { source: 'Help: deleting tasks', keys: 'delete remove task',
      text: 'Select the × on a card, then confirm with "Yes".' },
    { source: 'Help: filtering', keys: 'filter search find narrow clear',
      text: 'Use the filter bar above the board: project, assignee, priority or status.' },
    { source: 'Help: saving', keys: 'save saved refresh reload reset lost data persist',
      text: 'Nothing is saved. Refreshing the page resets the board to the sample tasks.' }
  ];

  var STOP = ('a an and are any at be can do does for from have how i in is it me my of on or ' +
    'please show tell that the there this to us we what which who with you about list all').split(' ');

  function tokens(text) {
    return (text.toLowerCase().match(/[a-z0-9]+/g) || [])
      .filter(function (word) { return word.length > 1 && STOP.indexOf(word) === -1; })
      .map(function (word) { return word.length > 3 ? word.replace(/s$/, '') : word; });
  }

  function taskText(t) {
    return t.id + ': ' + t.title + '. ' + t.status + ', ' + t.priority + ' priority, ' + t.assignee +
      ', due ' + formatDate(t.dueDate) + (isOverdue(t) ? ' (overdue)' : '') + '.';
  }

  // Rebuilt for every question so answers reflect the current board.
  function documents() {
    var docs = NOTES.map(function (n) {
      return { source: n.source, text: n.text, words: tokens(n.keys + ' ' + n.text) };
    });
    PROJECTS.forEach(function (project) {
      var b = projectBudget(project);
      var text = project + ': budget ' + money(b.budget) + ', spent ' + money(b.spent) + ', committed ' +
        money(b.committed) + ', ' + (b.left < 0 ? money(-b.left) + ' over budget.' : money(b.left) + ' left.');
      docs.push({ source: 'Budget', text: text, words: tokens(text + ' budget money cost funding spend remaining') });
    });
    state.tasks.forEach(function (t) {
      docs.push({ source: 'Task', text: taskText(t),
        words: tokens([taskText(t), t.project, t.category, t.description].join(' ')) });
    });
    return docs;
  }

  // Score each document by the question words it contains; rarer words count for more.
  function retrieve(question) {
    var docs = documents();
    var query = tokens(question).filter(function (w, i, all) { return all.indexOf(w) === i; });
    var weights = query.map(function (word) {
      var count = docs.filter(function (d) { return d.words.indexOf(word) !== -1; }).length;
      return count ? Math.log(1 + docs.length / count) : 0;
    });
    var scored = docs.map(function (d) {
      var score = query.reduce(function (sum, word, i) {
        return sum + (d.words.indexOf(word) !== -1 ? weights[i] : 0);
      }, 0);
      return { doc: d, score: score };
    }).filter(function (r) { return r.score > 0; });
    scored.sort(function (a, b) { return b.score - a.score; });
    if (!scored.length) return [];
    var cutoff = scored[0].score * 0.7;
    return scored.filter(function (r) { return r.score >= cutoff; }).map(function (r) { return r.doc; });
  }

  // "Overdue", "blocked", "critical" and the like need the complete list, not the best matches.
  function listTasks(question) {
    var q = question.toLowerCase();
    var tests = [];
    var labels = [];
    if (/over ?due|late\b/.test(q)) { tests.push(isOverdue); labels.push('overdue'); }
    STATUSES.forEach(function (s) {
      if (q.indexOf(s.toLowerCase()) !== -1) {
        tests.push(function (t) { return t.status === s; });
        labels.push(s);
      }
    });
    PRIORITIES.forEach(function (p) {
      if (new RegExp('\\b' + p.toLowerCase() + '\\b').test(q)) {
        tests.push(function (t) { return t.priority === p; });
        labels.push(p + ' priority');
      }
    });
    if (!tests.length) return null;
    var found = state.tasks.filter(function (t) { return tests.every(function (test) { return test(t); }); });
    var lines = found.slice(0, MAX_LIST).map(taskText);
    if (found.length > MAX_LIST) lines.push('...and ' + (found.length - MAX_LIST) + ' more on the board.');
    return [found.length + ' task(s) matching ' + labels.join(', ') + (found.length ? ':' : '.')].concat(lines);
  }

  function answer(question) {
    var list = listTasks(question);
    if (list) return list.join('\n');
    var hits = retrieve(question).slice(0, MAX_LIST);
    if (!hits.length) {
      return 'I could not find that. Try asking about the meeting, overdue or blocked tasks, ' +
        'a person, a project budget, or how to add a task.';
    }
    return hits.map(function (d) { return d.text + ' [' + d.source + ']'; }).join('\n');
  }

  /* ----- Voice ----- */
  function speak(text) {
    if (!('speechSynthesis' in window)) return;
    var speech = window.speechSynthesis;
    var utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.pitch = 1.2;
    // Only use a voice installed on this device; online voices send the text to their provider.
    var local = speech.getVoices().filter(function (v) { return v.localService && /^en/i.test(v.lang); })[0];
    if (local) utterance.voice = local;
    speech.cancel();
    speech.speak(utterance);
  }

  /* ----- Widget ----- */
  var CSS = [
    '.chat-toggle { position: fixed; right: 1rem; bottom: 1rem; z-index: 20; width: 64px; height: 64px; padding: 6px;',
    '  background: var(--hull); border: 3px solid var(--cyan); border-radius: 50%; box-shadow: 0 6px 20px rgba(0,0,0,.45); cursor: pointer; }',
    '.chat-toggle svg { display: block; width: 100%; height: 100%; }',
    '.chat-panel { position: fixed; right: 1rem; bottom: 6rem; z-index: 20; display: flex; flex-direction: column;',
    '  width: min(340px, calc(100vw - 2rem)); height: min(440px, calc(100vh - 7rem)); color: var(--ice);',
    '  background: var(--hull); border: 2px solid var(--cyan); border-radius: 20px; box-shadow: 0 12px 40px rgba(0,0,0,.5); }',
    '.chat-panel[hidden] { display: none; }',
    '.chat-head { display: flex; justify-content: space-between; align-items: center; padding: .5rem .5rem .5rem 1rem; border-bottom: 1px solid var(--line); }',
    '.chat-head h2 { margin: 0; font-size: 1rem; }',
    '.chat-head button { font-size: 1.4rem; line-height: 1; padding: .25rem .6rem; color: var(--ice); background: none; border: 0; cursor: pointer; }',
    '.chat-log { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: .5rem; padding: .75rem; }',
    '.chat-msg { max-width: 90%; margin: 0; padding: .5rem .75rem; white-space: pre-line; overflow-wrap: anywhere; font-size: .875rem; border-radius: 14px; }',
    '.chat-bot { align-self: flex-start; background: var(--well); border: 1px solid var(--line); border-bottom-left-radius: 4px; }',
    '.chat-user { align-self: flex-end; color: var(--field); background: var(--cyan); border-bottom-right-radius: 4px; }',
    '.chat-form { display: flex; gap: .5rem; padding: .75rem; border-top: 1px solid var(--line); }',
    '.chat-form input { flex: 1; min-width: 0; padding: .5rem .75rem; font: inherit; color: var(--ice); background: var(--well); border: 1px solid var(--line); border-radius: 999px; }',
    '.chat-form button { padding: .5rem 1rem; font: inherit; font-weight: 700; color: var(--field); background: var(--cyan); border: 0; border-radius: 999px; cursor: pointer; }',
    '.chat-toggle:focus-visible, .chat-panel button:focus-visible, .chat-panel input:focus-visible { outline: 3px solid var(--ice); outline-offset: 2px; }',
    '.toasts { bottom: 6rem; }'
  ].join('\n');

  var ROBOT = '<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">' +
    '<path d="M48 20V9" stroke="#9db4dc" stroke-width="5"/><circle cx="48" cy="9" r="7" fill="#d9365a"/>' +
    '<rect x="10" y="20" width="76" height="62" rx="24" fill="#e6f0ff"/>' +
    '<circle cx="34" cy="47" r="8" fill="#081a3c"/><circle cx="62" cy="47" r="8" fill="#081a3c"/>' +
    '<circle cx="25" cy="62" r="6" fill="#ff9bb3"/><circle cx="71" cy="62" r="6" fill="#ff9bb3"/>' +
    '<path d="M38 63q10 10 20 0" fill="none" stroke="#081a3c" stroke-width="5" stroke-linecap="round"/>' +
    '</svg>';

  function element(tag, attributes, html) {
    var node = document.createElement(tag);
    Object.keys(attributes).forEach(function (name) { node.setAttribute(name, attributes[name]); });
    if (html) node.innerHTML = html; // fixed markup only, never user text
    return node;
  }

  document.head.appendChild(element('style', {}, CSS));

  var toggle = element('button', { type: 'button', class: 'chat-toggle', 'aria-label': 'IT assistant chat',
    'aria-expanded': 'false', 'aria-controls': 'chat-panel' }, ROBOT);
  var panel = element('section', { id: 'chat-panel', class: 'chat-panel', 'aria-label': 'IT assistant', hidden: '' },
    '<div class="chat-head"><h2>IT assistant</h2><button type="button" aria-label="Close chat">×</button></div>' +
    '<div class="chat-log" role="log" aria-live="polite" tabindex="0" aria-label="Chat messages"></div>' +
    '<form class="chat-form"><input type="text" aria-label="Your question" placeholder="Ask about tasks or budgets" maxlength="200" autocomplete="off">' +
    '<button type="submit">Send</button></form>');
  document.body.appendChild(toggle);
  document.body.appendChild(panel);

  var log = panel.querySelector('.chat-log');
  var input = panel.querySelector('input');

  function say(who, text) {
    var message = element('p', { class: 'chat-msg chat-' + who });
    message.textContent = text;
    log.appendChild(message);
    log.scrollTop = message.offsetTop - log.offsetTop;
  }

  function setOpen(open) {
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      if (!log.children.length) say('bot', GREETING);
      speak(GREETING);
      input.focus();
    } else {
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      toggle.focus();
    }
  }

  toggle.addEventListener('click', function () { setOpen(panel.hidden); });
  panel.querySelector('.chat-head button').addEventListener('click', function () { setOpen(false); });
  panel.addEventListener('keydown', function (event) { if (event.key === 'Escape') setOpen(false); });
  panel.querySelector('form').addEventListener('submit', function (event) {
    event.preventDefault();
    var question = input.value.trim();
    if (!question) return;
    input.value = '';
    say('user', question);
    say('bot', answer(question));
  });

  // Ask the browser to load its voice list now so it is ready at the first click.
  if ('speechSynthesis' in window) window.speechSynthesis.getVoices();
})();
