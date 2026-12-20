// Vidrio líquido con distorsión: el fondo se ondula detrás de los paneles al deslizar.
// Solo en navegadores con motor Chromium (Chrome, Edge, Android). En iPhone/iPad (Safari y cualquier app) queda el vidrio de siempre.
(function () {
  var ua = navigator.userAgent || '';
  var ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var chromium = !!(navigator.userAgentData && navigator.userAgentData.brands && navigator.userAgentData.brands.some(function (b) { return /Chromium/.test(b.brand); })) || /Chrome\/|Chromium\//.test(ua);
  if (ios || !chromium) return;
  if (window.matchMedia && (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(prefers-reduced-transparency: reduce)').matches)) return;
  function go() {
    if (document.getElementById('lgd')) return;
    var d = document.createElement('div');
    d.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="lgd" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency="0.008 0.014" numOctaves="2" seed="7" result="n"/><feGaussianBlur in="n" stdDeviation="1.5" result="nb"/><feDisplacementMap in="SourceGraphic" in2="nb" scale="46" xChannelSelector="R" yChannelSelector="G"/></filter></svg>';
    document.body.appendChild(d.firstChild);
    document.documentElement.classList.add('lg-distort');
  }
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go);
})();
