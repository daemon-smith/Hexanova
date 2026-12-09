import artwork from '../assets/skillup-hero.png';

export default function HeroArtwork() {
  function tilt(event) {
    if (!window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches) return;
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--tilt-x', `${(0.5 - (event.clientY - box.top) / box.height) * 8}deg`);
    event.currentTarget.style.setProperty('--tilt-y', `${((event.clientX - box.left) / box.width - 0.5) * 10}deg`);
  }
  function reset(event) {
    event.currentTarget.style.setProperty('--tilt-x', '0deg');
    event.currentTarget.style.setProperty('--tilt-y', '0deg');
  }
  return <div className="hero-artwork" onPointerMove={tilt} onPointerLeave={reset} aria-hidden="true">
    <div className="hero-artwork-tilt"><img className="hero-artwork-image" src={artwork} alt="" width="1280" height="1280" draggable="false" fetchPriority="high" /></div>
  </div>;
}
