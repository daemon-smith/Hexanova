export const formatPrize = (amount) => new Intl.NumberFormat('en-IN').format(amount);

export function filterChallenges(challenges, query) {
  const search = query.trim().toLowerCase();
  return challenges.filter((challenge) =>
    [challenge.title, challenge.category, challenge.company, challenge.requirements].some((value) => value.toLowerCase().includes(search)),
  );
}

export function filterEvents(events, category) {
  return category === 'All' ? events : events.filter((event) => event.category === category);
}
