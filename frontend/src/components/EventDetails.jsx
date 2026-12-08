import OfferPoster from './OfferPoster.jsx';

export function eventStatus(event, now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Yangon', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  if (event.endDate && event.endDate < today) return 'Past event';
  if (event.deadline && event.deadline < today) return 'Registration deadline passed';
  return event.deadline ? 'Registration open' : 'Registration deadline not specified';
}

function LinkedText({ text }) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((part, index) => /^https?:\/\//.test(part)
    ? <a key={index} href={part} target="_blank" rel="noopener noreferrer" className="break-all text-brown underline underline-offset-2">{part}</a>
    : part);
}

export default function EventDetails({ event }) {
  if (!event.external) return <><span className="event-tag mt-5 inline-flex">{event.category}</span><p className="mt-5 font-medium">{event.date}</p><p className="mt-2 text-sm text-muted">{event.location}</p><p className="mt-6 text-sm leading-relaxed text-muted">{event.details}</p><a href="#info-offer" className="button-secondary mt-6 inline-flex">Explore Info Offer</a></>;
  return <>
    <OfferPoster event={event} detail />
    <div className="mt-5 flex flex-wrap items-center gap-3"><span className="event-tag">{event.category}</span><span className="text-sm text-brown">{eventStatus(event)}</span></div>
    <p className="mt-5 font-medium">{event.date}</p><p className="mt-2 text-sm text-muted">{event.location}</p>
    <div className="mt-6 grid gap-5">{event.details.split('\n\n').map((section, index) => { const [heading, ...lines] = section.split('\n'); return <section key={index}><h3 className="font-semibold">{heading}</h3>{lines.length > 0 && <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-muted"><LinkedText text={lines.join('\n')} /></p>}</section>; })}</div>
    <div className="mt-7 flex flex-wrap gap-3">{event.applicationUrl && <a className="button-secondary" href={event.applicationUrl} target="_blank" rel="noopener noreferrer">View organiser’s form</a>}{event.sessionUrl && <a className="button-secondary" href={event.sessionUrl} target="_blank" rel="noopener noreferrer">Past information-session link</a>}</div>
    <p className="mt-5 text-xs leading-relaxed text-muted">Details and links are from the supplied event announcements. A form link does not guarantee registration is still available. Confirm changes with the organiser.</p>
  </>;
}
