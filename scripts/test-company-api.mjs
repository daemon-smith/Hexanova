import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

// Run against a disposable database and a local PHP API using that same database.
assert.match(process.env.DB_NAME ?? '', /^skillup_.*test/, 'Set DB_NAME to a disposable SkillUp test database.');
const base = new URL(process.env.API_TEST_URL || 'http://127.0.0.1:8017/api');
assert.ok(['localhost', '127.0.0.1'].includes(base.hostname), 'This test creates accounts and publishes posts. Use a local API.');

function client() {
  let cookie = '';
  let csrf = '';
  return async (path, status, body) => {
    const response = await fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { Cookie: cookie, 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, `${path}: ${JSON.stringify(data)}`);
    csrf = data.csrf ?? csrf;
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    return data;
  };
}

const stamp = Date.now();
const account = (prefix) => ({ name: 'Test User', email: `${prefix}-${stamp}@example.com`, password: 'company-test-password' });
const admin = client(), member = client(), company = client(), otherCompany = client(), guest = client();
for (const actor of [admin, member, company, otherCompany, guest]) await actor('/session', 200);

await guest('/auth/register', 422, { ...account('forged-admin'), accountType: 'admin' });
const adminAccount = account('admin');
await admin('/auth/register', 201, adminAccount);
const grant = spawnSync(process.execPath, ['scripts/php.mjs', 'backend/admin.php', adminAccount.email], { encoding: 'utf8' });
assert.equal(grant.status, 0, grant.stderr);
await member('/auth/register', 201, account('member'));
const profile = { accountType: 'company', companyName: 'Test Company', website: 'https://example.com' };
const first = await company('/auth/register', 201, { ...account('company'), ...profile });
const second = await otherCompany('/auth/register', 201, { ...account('other'), ...profile, companyName: 'Other Company' });
assert.equal(first.user.role, 'company');
assert.equal((await company('/company/dashboard', 200)).profile.status, 'pending');
await company('/company/submissions', 403, {});
await member('/company/dashboard', 403);
await company('/admin/company-review', 403);
await member(`/admin/company-review/companies/${first.user.id}`, 403, { decision: 'approved' });
const review = await admin('/admin/company-review', 200);
assert.ok(review.companies.some((item) => Number(item.user_id) === Number(first.user.id)));
for (const registration of [first, second]) {
  await admin(`/admin/company-review/companies/${registration.user.id}`, 200, { decision: 'approved' });
}

const future = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const challenge = { kind: 'challenge', title: `Company challenge ${stamp}`, category: 'Frontend & Web', description: 'Build a responsive company dashboard.', prize: '50000', requirements: 'React', deadline: future, skills: 'React\nCSS', deliverables: 'Working demo' };
const offer = { kind: 'offer', title: `Company event ${stamp}`, category: 'Events', description: 'Learn about building a company dashboard.', date: future, location: 'Online', details: 'The session includes a working demo.', applicationUrl: 'https://example.com/register' };
await company('/company/submissions', 422, { ...offer, applicationUrl: 'javascript:alert(1)' });
await company('/company/submissions', 422, { ...offer, imageUrl: 'javascript:alert(1)' });
offer.imageUrl = 'https://example.com/announcement.jpg';
await company('/company/submissions', 201, challenge);
await company('/company/submissions', 201, offer);
await company('/company/submissions', 201, { ...offer, title: `${offer.title} rejected` });
assert.ok(!(await guest('/challenges', 200)).challenges.some((row) => row.title === challenge.title));
assert.ok(!(await guest('/events', 200)).events.some((row) => row.title === offer.title));
const { posts } = await admin('/admin/company-review', 200);
for (const [submission, decision] of [[challenge, 'approved'], [offer, 'approved'], [{ title: `${offer.title} rejected` }, 'rejected']]) {
  const post = posts.find((row) => row.payload.title === submission.title);
  assert.ok(post);
  await admin(`/admin/company-review/posts/${post.id}`, 200, { decision });
  await admin(`/admin/company-review/posts/${post.id}`, 409, { decision });
}

const live = (await guest('/challenges', 200)).challenges.find((row) => row.title === challenge.title);
assert.equal(live.company, profile.companyName);
for (const actor of [company, otherCompany, admin]) {
  await actor(`/challenges/${live.id}/applications`, 403, { portfolioUrl: 'https://example.com/work', motivation: 'This non-member account must not be allowed to participate.' });
}
const { events } = await guest('/events', 200);
assert.ok(events.some((row) => row.title === offer.title));
assert.equal(events.find((row) => row.title === offer.title).imageUrl, offer.imageUrl);
assert.ok(!events.some((row) => row.title === `${offer.title} rejected`));
await member(`/challenges/${live.id}/applications`, 201, { portfolioUrl: 'https://example.com/work', motivation: 'I would like to contribute my frontend experience to the company.' });
assert.equal((await company('/company/dashboard', 200)).applications[0].title, challenge.title);
assert.equal((await otherCompany('/company/dashboard', 200)).applications.length, 0);
const applicant = (await company('/company/dashboard', 200)).applications[0];
const winnerPath = `/company/applications/${applicant.id}/winner`;
const projectPath = `/applications/${applicant.id}/project`;
const project = { projectUrl: 'https://example.com/completed-project', description: 'Completed responsive dashboard with keyboard navigation.' };
await guest(projectPath, 401, project);
await otherCompany(projectPath, 403, project);
await company(projectPath, 403, project);
await admin(projectPath, 403, project);
await member(projectPath, 422, { ...project, projectUrl: 'javascript:alert(1)' });
await member(projectPath, 422, { ...project, projectUrl: '' });
await company(winnerPath, 409, {});
await member(projectPath, 200, project);
await member(projectPath, 200, { ...project, description: 'Updated project with accessible navigation and responsive views.' });
assert.equal((await company('/company/dashboard', 200)).applications[0].project_url, project.projectUrl);
assert.match((await member('/me/activity', 200)).applications[0].project_description, /^Updated project/);
await guest(winnerPath, 401, {});
await member(winnerPath, 403, {});
await otherCompany(winnerPath, 404, {});
await company('/company/applications/999999999/winner', 404, {});
await company(winnerPath, 200, {});
await member(projectPath, 409, project);
await company(winnerPath, 409, {});
assert.equal((await company('/company/dashboard', 200)).applications[0].status, 'winner');
assert.equal((await member('/me/activity', 200)).applications[0].status, 'winner');
assert.ok((await guest('/winners', 200)).winners.some((row) => Number(row.id) === Number(live.id) && row.winner === 'Test User'));
assert.ok(!(await guest('/challenges', 200)).challenges.some((row) => Number(row.id) === Number(live.id)));
await company('/company/submissions', 201, { ...offer, title: `${offer.title} pending deletion` });
const ownPosts = (await company('/company/dashboard', 200)).posts;
const pending = ownPosts.find((row) => row.title === `${offer.title} pending deletion`);
const deletePath = (id) => `/company/submissions/${id}/delete`;
await guest(deletePath(pending.id), 401, {});
await member(deletePath(pending.id), 403, {});
await otherCompany(deletePath(pending.id), 404, {});
assert.ok((await company('/company/dashboard', 200)).posts.some((row) => row.id === pending.id));
for (const post of ownPosts) {
  await company(deletePath(post.id), 200, {});
  await company(deletePath(post.id), 404, {});
  await admin(`/admin/company-review/posts/${post.id}`, 409, { decision: 'approved' });
}
const deleted = await company('/company/dashboard', 200);
assert.equal(deleted.posts.length, 0);
assert.equal(deleted.applications.length, 0);
assert.ok(!(await guest('/challenges', 200)).challenges.some((row) => row.title === challenge.title));
assert.ok(!(await guest('/events', 200)).events.some((row) => row.title === offer.title));
console.log('Company signup, permissions, moderation, publication, applicant isolation, and post deletion passed.');

await member('/admin/challenges', 403);
for (const submission of [challenge, offer]) {
  await company('/company/submissions', 201, submission);
  const post = (await company('/company/dashboard', 200)).posts[0];
  await admin(`/admin/company-review/posts/${post.id}`, 200, { decision: 'approved' });
  const published = (await company('/company/dashboard', 200)).posts[0];
  const resource = submission.kind === 'challenge' ? 'challenges' : 'events';
  const path = `/admin/${resource}/${published.published_id}/delete`;
  assert.ok((await admin(`/admin/${resource}`, 200))[resource].some((row) => Number(row.id) === Number(published.published_id)));
  if (resource === 'challenges') {
    await member(`/challenges/${published.published_id}/applications`, 201, { portfolioUrl: 'https://example.com/work', motivation: 'I would like to contribute my frontend experience to the company.' });
  } else {
    await member(`/events/${published.published_id}/registrations`, 201, {});
  }
  await guest(path, 401, {});
  await member(path, 403, {});
  await company(path, 403, {});
  await admin(path, 200, {});
  await admin(path, 404, {});
  assert.ok(!(await guest(`/${resource}`, 200))[resource].some((row) => Number(row.id) === Number(published.published_id)));
  assert.ok(!(await company('/company/dashboard', 200)).posts.some((row) => Number(row.id) === Number(post.id)));
}
assert.equal((await company('/company/dashboard', 200)).applications.length, 0);
const activity = await member('/me/activity', 200);
assert.equal(activity.applications.length, 0);
assert.equal(activity.events.length, 0);
console.log('Admin post deletion, permissions, submission cleanup, and related activity cleanup passed.');
