import { readFile, writeFile, mkdir } from 'node:fs/promises';

const dir = new URL('.', import.meta.url);
const { username } = JSON.parse(await readFile(new URL('config.json', dir)));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('Sem GITHUB_TOKEN: nada foi buscado, os cards usam dados de exemplo.');
  process.exit(0);
}

const query = `query($login:String!){ user(login:$login){
  followers{totalCount} pullRequests{totalCount} issues{totalCount}
  repositories(first:100, ownerAffiliations:OWNER, privacy:PUBLIC, isFork:false){
    totalCount nodes{ stargazerCount languages(first:20){ edges{ size node{ name } } } } }
  contributionsCollection{ totalCommitContributions
    contributionCalendar{ totalContributions weeks{ contributionDays{ date weekday contributionCount } } } }
}}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${token}`, 'User-Agent': 'profile-cards' },
  body: JSON.stringify({ query, variables: { login: username } }),
});
const body = await res.json();
if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors ?? body));
const u = body.data.user;

const languages = {};
for (const repo of u.repositories.nodes)
  for (const { size, node } of repo.languages.edges) languages[node.name] = (languages[node.name] ?? 0) + size;

await mkdir(new URL('data/', dir), { recursive: true });
await writeFile(new URL('data/github.json', dir), JSON.stringify({
  commits: u.contributionsCollection.totalCommitContributions,
  prs: u.pullRequests.totalCount,
  issues: u.issues.totalCount,
  stars: u.repositories.nodes.reduce((n, r) => n + r.stargazerCount, 0),
  repos: u.repositories.totalCount,
  followers: u.followers.totalCount,
  languages,
  total: u.contributionsCollection.contributionCalendar.totalContributions,
  weeks: u.contributionsCollection.contributionCalendar.weeks.map(w =>
    w.contributionDays.map(d => ({ date: d.date, weekday: d.weekday, count: d.contributionCount }))),
}, null, 2));
console.log('Dados salvos em profile/data/github.json');
