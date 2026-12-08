const files = import.meta.glob('../assets/offers/*.{jpg,jpeg,png,webp}', { eager: true, query: '?url', import: 'default' });
const names = { 101: 'code2career', 102: 'mandalay-youth', 103: 'one-project-one-week', 104: 'gew-2026', 105: 'science-film-festival', 106: 'tai-iron-works' };

export default function OfferPoster({ event, detail = false }) {
  const entry = Object.entries(files).find(([path]) => path.split('/').pop().replace(/\.[^.]+$/, '') === names[event.id]);
  const image = event.imageUrl || entry?.[1];
  if (!image) return null;
  return <a href={image} target="_blank" rel="noopener noreferrer" className={detail ? 'mt-5 block' : 'mb-6 block'} aria-label={`Open full poster for ${event.title}`}><img src={image} alt={`${event.title} event poster`} loading="lazy" className={detail ? 'w-full rounded-xl object-contain' : 'h-72 w-full rounded-xl bg-canvas object-contain'} /></a>;
}
