// Public profile only. No request data, credentials or configurable upstream URLs.
const account = 'srrejvi2';
const endpoints = [
  `https://api.github.com/users/${account}/repos?type=owner&sort=pushed&direction=desc&per_page=100`,
  `https://api.github.com/users/${account}/events/public?per_page=100`,
  `https://api.github.com/search/commits?q=author%3A${account}+user%3A${account}&sort=committer-date&order=desc&per_page=12`
];
const maxBytes = 1_500_000;
const owner = value => typeof value === 'string' && value.toLowerCase() === account;
const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
const timestamp = value => typeof value === 'string' && Number.isFinite(Date.parse(value))
  ? new Date(value).toISOString() : null;
const eventNames = new Map([
  ['PushEvent', 'Push'], ['CreateEvent', 'Creation'], ['ReleaseEvent', 'Release'],
  ['PullRequestEvent', 'Pull request'], ['IssuesEvent', 'Issue'], ['IssueCommentEvent', 'Comment'],
  ['PullRequestReviewEvent', 'Review'], ['ForkEvent', 'Fork'], ['WatchEvent', 'Star']
]);

async function readPublic(url) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(18000), credentials: 'omit', redirect: 'error',
    headers: {
      accept: 'application/vnd.github+json',
      'user-agent': 'srrejvi2-public-portfolio',
      'x-github-api-version': '2026-03-10'
    }
  });
  if (!response.ok || Number(response.headers.get('content-length')) > maxBytes ||
      !response.headers.get('content-type')?.startsWith('application/json')) {
    await response.body?.cancel();
    return null;
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.length;
    if (bytes > maxBytes) return null;
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function refresh() {
  const [repos, activity, search] = await Promise.all(endpoints.map(url => readPublic(url).catch(() => null)));
  if (!Array.isArray(repos)) return { available: false };

  // Recheck both ID and name against the current public repo list before
  // including activity. Never forward raw events, messages or identities.
  const names = new Map();
  const repositories = [];
  for (const repo of repos.slice(0, 100)) {
    if (!owner(repo?.owner?.login) || repo.private !== false || repo.visibility !== 'public' ||
        !count(repo.id) || typeof repo.name !== 'string' ||
        !/^[A-Za-z0-9_.-]{1,100}$/.test(repo.name) || /^\.+$/.test(repo.name)) continue;
    names.set(repo.id, repo.name);
    const language = typeof repo.language === 'string' && /^[\p{L}\d .+#_-]{1,48}$/u.test(repo.language)
      ? repo.language : '';
    repositories.push({
      name: repo.name, language, stars: count(repo.stargazers_count),
      forks: count(repo.forks_count), pushedAt: timestamp(repo.pushed_at), fork: repo.fork === true
    });
  }
  const match = repo => {
    const name = names.get(repo?.id);
    return name && repo.name?.toLowerCase?.() === `${account}/${name.toLowerCase()}` ? name : null;
  };
  const events = Array.isArray(activity) ? activity.slice(0, 100).flatMap(event => {
    if (event?.public !== true || !owner(event.actor?.login)) return [];
    const name = match(event.repo), date = timestamp(event.created_at);
    return name && date ? [{ name, date, kind: eventNames.get(event.type) || 'Activity' }] : [];
  }) : null;
  const commits = Array.isArray(search?.items) ? search.items.slice(0, 12).flatMap(item => {
    const repo = item?.repository;
    if (repo?.private !== false || !owner(item.author?.login) ||
        typeof item.sha !== 'string' || !/^[a-f0-9]{40}$/.test(item.sha)) return [];
    const name = match({ id: repo.id, name: repo.full_name }), date = timestamp(item.commit?.committer?.date);
    return name && date ? [{ name, date, sha: item.sha }] : [];
  }) : null;
  return { available: true, fetchedAt: new Date().toISOString(), repositories, events, commits };
}

let result, pending, expires = 0;
export async function getGitHub() {
  if (Date.now() < expires) return result;
  // Bounded, single-flight process cache, including negative results so
  // provider downtime doesn't cause a new upstream call per visitor.
  pending ??= refresh().catch(() => ({ available: false })).then(data => {
    result = data;
    expires = Date.now() + (data.available ? 20 : 5) * 60_000;
    return data;
  }).finally(() => { pending = null; });
  return pending;
}
