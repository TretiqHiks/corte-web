/* Team section background loop.
   Plays only while the section is on screen; with reduced motion it never
   plays and the poster frame stays as a still background. */
(function () {
  var video = document.querySelector('.team__video');
  if (!video) return;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reduce.matches || !('IntersectionObserver' in window)) return;

  new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) {
        var p = video.play();
        if (p && p.catch) p.catch(function () {});
      } else {
        video.pause();
      }
    });
  }, { threshold: 0.1 }).observe(video);
})();
