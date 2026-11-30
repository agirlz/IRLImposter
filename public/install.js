// "Install" button for the ☰ menus: adds IRL Imposter to the device's home
// screen as an app. Browsers only offer a real install prompt over https
// (or on localhost); everywhere else the button explains how to do it by
// hand. Hidden when already running as the installed app, or inside the
// Android app.
(function () {
  var deferred = null;
  var isStandalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  // The Android app shows these pages in a WebView ("; wv)" in its user agent).
  var inAndroidApp = !!window.cordova || /; wv\)/.test(navigator.userAgent);
  var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var buttons = [];

  if ("serviceWorker" in navigator && window.isSecureContext) {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  }
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferred = e;
  });
  window.addEventListener("appinstalled", function () {
    deferred = null;
    buttons.forEach(function (b) { b.btn.hidden = true; b.hint.hidden = true; });
  });

  function howTo() {
    if (isIOS) return "On iPhone or iPad: open this page in Safari, tap the Share button, then \"Add to Home Screen\".";
    if (!window.isSecureContext) return "Your browser only installs apps from a secure (https) address. Open the online version, or use your browser's menu ⋮ then \"Add to Home screen\".";
    return "Use your browser's menu ⋮ then \"Install app\" or \"Add to Home screen\".";
  }

  // attach(button, hintElement): wires one menu's Install button.
  window.IRLInstall = {
    attach: function (btn, hint) {
      if (!btn) return;
      if (isStandalone || inAndroidApp) { btn.hidden = true; if (hint) hint.hidden = true; return; }
      buttons.push({ btn: btn, hint: hint || { hidden: true } });
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        if (deferred) {
          deferred.prompt();
          deferred.userChoice.finally(function () { deferred = null; });
          return;
        }
        if (hint) { hint.textContent = howTo(); hint.hidden = false; }
      });
    },
  };
})();
