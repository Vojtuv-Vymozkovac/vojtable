'use strict';
// This public page only installs the existing app. Google sign-in starts
// from the installed icon, never in the messaging app's embedded browser.
const byId = id => document.getElementById(id);
const install = byId('install');
const setupURL = new URL('./android.html', location.href);
const ua = navigator.userAgent;
const embedded = /\bwv\b|WhatsApp|Instagram|FBAN|FBAV|Line\//i.test(ua);
const otherBrowser = !/Chrome\//.test(ua) || /SamsungBrowser|EdgA|OPR\//.test(ua);
let promptEvent;

function showHelp() {
  byId('help').open = true;
}

function finish() {
  promptEvent = null;
  byId('setup').hidden = true;
  byId('subtitle').textContent = 'Installation started';
  byId('next').querySelector('h2').textContent = 'Look for the new icon on your phone';
}

if (matchMedia('(display-mode: standalone)').matches) {
  // Android may open a second tap on the shared link in Vojtable itself.
  location.replace('./');
} else {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'}).catch(showHelp);
  }
  if (/Android/.test(ua) && (embedded || otherBrowser)) {
    byId('steps').hidden = true;
    byId('handoff').hidden = false;
    byId('help').querySelector('summary').textContent = 'Chrome didn’t open?';
    byId('chrome').addEventListener('click',showHelp);
    const fallback = encodeURIComponent(setupURL.href + '?help');
    byId('chrome').href = 'intent://' + setupURL.host + setupURL.pathname +
      '#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + fallback + ';end';
  }
  if (new URLSearchParams(location.search).has('help')) showHelp();

  // Only offer the native prompt when the browser actually provides it.
  window.addEventListener('beforeinstallprompt', event => {
    if (embedded || byId('setup').hidden) return;
    event.preventDefault();
    promptEvent = event;
    byId('handoff').hidden = byId('steps').hidden = byId('help').hidden = true;
    install.hidden = false;
    install.disabled = false;
  });
  window.addEventListener('appinstalled', finish);
  install.addEventListener('click', async () => {
    const current = promptEvent;
    if (!current) return;
    promptEvent = null;
    install.disabled = true;
    try {
      await current.prompt();
      if ((await current.userChoice).outcome === 'accepted') return finish();
    } catch { /* Continue with the browser menu. */ }
    if (promptEvent || byId('setup').hidden) return;
    install.hidden = true;
    byId('help').hidden = false;
    byId('steps').hidden = otherBrowser;
    byId('handoff').hidden = !otherBrowser;
  });
  byId('copy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(setupURL.href);
      byId('copy').textContent = 'Copied · Paste into Chrome';
    } catch {
      const field = byId('link');
      field.value = setupURL.href;
      field.hidden = false;
      field.select();
    }
  });
}
