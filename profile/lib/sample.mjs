// Stand-in numbers, only used when nothing has been fetched. Cards label them "Sample data".
import { random } from './card.mjs';

export function sampleData() {
  const rnd = random('sample');
  const start = Date.UTC(2025, 0, 5); // a Sunday
  const days = Array.from({ length: 365 }, (_, i) => {
    const busy = (i >= 200 && i < 217) || rnd() < 0.45;
    const count = busy ? 1 + Math.floor(rnd() ** 2 * 11) : 0;
    return { date: new Date(start + i * 86400000).toISOString().slice(0, 10), count, level: Math.min(4, Math.ceil(count / 3)) };
  });
  return {
    stats: { commits: 420, pullRequests: 18, issues: 7, stars: 3, repos: 12, followers: 5 },
    total: days.reduce((sum, d) => sum + d.count, 0),
    days,
    languages: [
      { name: 'C', size: 46 },
      { name: 'C++', size: 24 },
      { name: 'Python', size: 16 },
      { name: 'JavaScript', size: 9 },
      { name: 'CMake', size: 5 },
    ],
  };
}
