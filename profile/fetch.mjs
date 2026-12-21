// Reads public GitHub data and saves it to profile/data/github.json.
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set: skipping the fetch. Cards will use saved or sample data.');
  process.exit(0);
}

const config = JSON.parse(await readFile(new URL('./config.json', import.meta.url), 'utf8'));
const login = config.username;

async function graphql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`GitHub API answered ${res.status} ${res.statusText}`);
  const body = await res.json();
  if (body.errors) throw new Error(body.errors.map((e) => e.message).join('; '));
  return body.data;
}

const { user, prs, issues } = await graphql(
  `query ($login: String!, $prQuery: String!, $issueQuery: String!) {
    user(login: $login) {
      followers { totalCount }
      contributionsCollection {
        contributionYears
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount contributionLevel } }
        }
      }
    }
    prs: search(query: $prQuery, type: ISSUE) { issueCount }
    issues: search(query: $issueQuery, type: ISSUE) { issueCount }
  }`,
  { login, prQuery: `author:${login} is:pr is:public`, issueQuery: `author:${login} is:issue is:public` },
);
if (!user) throw new Error(`No GitHub user called ${login}`);

// Commits for all time: the API only answers one year at a time.
let commits = 0;
for (const year of user.contributionsCollection.contributionYears) {
  const data = await graphql(
    `query ($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) { contributionsCollection(from: $from, to: $to) { totalCommitContributions } }
    }`,
    { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` },
  );
  commits += data.user.contributionsCollection.totalCommitContributions;
}

let repos = 0;
let stars = 0;
const languages = new Map();
let after = null;
do {
  const data = await graphql(
    `query ($login: String!, $after: String) {
      user(login: $login) {
        repositories(ownerAffiliations: OWNER, privacy: PUBLIC, first: 100, after: $after) {
          totalCount
          pageInfo { hasNextPage endCursor }
          nodes {
            isFork
            stargazerCount
            languages(first: 20) { edges { size node { name } } }
          }
        }
      }
    }`,
    { login, after },
  );
  const page = data.user.repositories;
  repos = page.totalCount;
  for (const repo of page.nodes) {
    if (repo.isFork) continue;
    stars += repo.stargazerCount;
    for (const { size, node } of repo.languages.edges) {
      languages.set(node.name, (languages.get(node.name) ?? 0) + size);
    }
  }
  after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (after);

const calendar = user.contributionsCollection.contributionCalendar;
const LEVELS = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE'];

const result = {
  stats: { commits, pullRequests: prs.issueCount, issues: issues.issueCount, stars, repos, followers: user.followers.totalCount },
  total: calendar.totalContributions,
  days: calendar.weeks.flatMap((w) =>
    w.contributionDays.map((d) => ({ date: d.date, count: d.contributionCount, level: LEVELS.indexOf(d.contributionLevel) })),
  ),
  languages: [...languages].map(([name, size]) => ({ name, size })).sort((a, b) => b.size - a.size || a.name.localeCompare(b.name)),
};

await mkdir(new URL('./data/', import.meta.url), { recursive: true });
await writeFile(new URL('./data/github.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log(`Saved profile/data/github.json (${result.days.length} days, ${result.stats.repos} repos).`);
