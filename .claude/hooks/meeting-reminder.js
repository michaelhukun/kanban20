// Website popup (not a Claude Code hook): after 10 seconds on the page, show a
// meeting reminder once per page load. Loaded by index.html. Nothing is stored.
(function () {
  'use strict';

  var DELAY_MS = 10000;
  var remaining = DELAY_MS;
  var startedAt = 0;
  var timer = null;

  var CSS = [
    '.meeting-dialog { width: min(360px, calc(100vw - 2rem)); margin: auto; padding: 1.5rem; text-align: center;',
    '  color: var(--ice); background: var(--hull); border: 3px solid var(--cyan); border-radius: 24px;',
    '  box-shadow: 0 12px 40px rgba(0,0,0,.5); }',
    '.meeting-dialog::backdrop { background: rgba(4,12,30,.65); }',
    '.meeting-dialog[open] { animation: meeting-pop .35s ease-out; }',
    '.meeting-dialog svg { width: 96px; height: 96px; }',
    '.meeting-dialog h2 { margin: .5rem 0; font-size: 1.35rem; }',
    '.meeting-dialog p { margin: .35rem 0; }',
    '.meeting-dialog .meeting-must { display: inline-block; margin-top: .5rem; padding: .25rem .75rem;',
    '  border: 2px solid var(--critical); border-radius: 999px; font-weight: 700; }',
    '.meeting-dialog button { margin-top: 1rem; padding: .6rem 1.5rem; font: inherit; font-weight: 700;',
    '  color: var(--field); background: var(--cyan); border: 0; border-radius: 999px; cursor: pointer; }',
    '.meeting-dialog button:focus-visible { outline: 3px solid var(--ice); outline-offset: 3px; }',
    '@keyframes meeting-pop { from { transform: scale(.7); opacity: 0; } to { transform: scale(1); opacity: 1; } }',
    '@media (prefers-reduced-motion: reduce) { .meeting-dialog[open] { animation: none; } }'
  ].join('\n');

  // A small robot holding up the news.
  var ROBOT = '<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">' +
    '<path d="M48 20V9" stroke="#9db4dc" stroke-width="4"/><circle cx="48" cy="8" r="6" fill="#d9365a"/>' +
    '<rect x="16" y="20" width="64" height="56" rx="20" fill="#e6f0ff"/>' +
    '<rect x="8" y="38" width="8" height="20" rx="4" fill="#4cc9f0"/><rect x="80" y="38" width="8" height="20" rx="4" fill="#4cc9f0"/>' +
    '<circle cx="36" cy="45" r="7" fill="#081a3c"/><circle cx="60" cy="45" r="7" fill="#081a3c"/>' +
    '<circle cx="38" cy="43" r="2.5" fill="#fff"/><circle cx="62" cy="43" r="2.5" fill="#fff"/>' +
    '<circle cx="28" cy="58" r="5" fill="#ff9bb3"/><circle cx="68" cy="58" r="5" fill="#ff9bb3"/>' +
    '<path d="M39 60q9 9 18 0" fill="none" stroke="#081a3c" stroke-width="4" stroke-linecap="round"/>' +
    '</svg>';

  function showReminder() {
    var style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);

    var dialog = document.createElement('dialog');
    dialog.className = 'meeting-dialog';
    dialog.setAttribute('aria-labelledby', 'meeting-title');
    dialog.setAttribute('aria-describedby', 'meeting-details');
    dialog.innerHTML = ROBOT +
      '<h2 id="meeting-title">Psst! IT meeting</h2>' +
      '<div id="meeting-details">' +
      '<p>Next <strong>Wednesday, 30 December</strong></p>' +
      '<p><strong>10:00 am</strong> in <strong>Room 888</strong></p>' +
      '<p class="meeting-must">Attendance is mandatory</p>' +
      '</div>' +
      '<form method="dialog"><button autofocus>Got it, see you there!</button></form>';
    dialog.addEventListener('close', function () { dialog.remove(); });
    document.body.appendChild(dialog);
    dialog.showModal();
  }

  // Only time with the tab on screen counts towards the 10 seconds.
  function onVisibilityChange() {
    if (document.visibilityState === 'visible') {
      startedAt = Date.now();
      timer = setTimeout(function () {
        document.removeEventListener('visibilitychange', onVisibilityChange);
        showReminder();
      }, remaining);
    } else if (timer !== null) {
      clearTimeout(timer);
      timer = null;
      remaining -= Date.now() - startedAt;
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange);
  onVisibilityChange();
})();
