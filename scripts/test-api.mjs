import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

// Run only against a disposable development database. This creates a test account.
const base = process.env.API_TEST_URL || 'http://127.0.0.1:8000/api';
let cookie = '', csrf = '';
async function request(path, { method = 'GET', body, token = csrf } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(method !== 'GET' ? { 'X-CSRF-Token': token } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const setCookie = response.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const data = await response.json();
  if (data.csrf) csrf = data.csrf;
  return { status: response.status, data, headers: response.headers };
}

const health = await request('/health');
assert.equal(health.status, 200, 'Database connection');
assert.match(health.headers.get('set-cookie') || '', /HttpOnly/i);
const session = await request('/session');
assert.equal(session.data.user, null);
assert.equal(csrf.length, 64);
assert.equal((await request('/me/activity')).status, 401);
assert.equal((await request('/auth/register', { method: 'POST', token: 'invalid', body: {} })).status, 403);

const challenges = (await request('/challenges')).data.challenges;
const events = (await request('/events')).data.events;
assert.equal(challenges.length, 2);
assert.equal(events.length, 6);
assert.equal(challenges[0].prize, 300000);
assert.ok(Array.isArray(challenges[0].deliverables));

const account = { name: 'SkillUp Test', email: `test-${Date.now()}@example.com`, password: 'a-test-password-2026' };
const registration = await request('/auth/register', { method: 'POST', body: account });
assert.equal(registration.status, 201, JSON.stringify(registration.data));
assert.equal(registration.data.user.email, account.email);
assert.equal(registration.data.user.password_hash, undefined);
assert.equal((await request('/session')).data.user.email, account.email);
assert.equal(registration.data.user.role, 'member');
assert.equal((await request('/admin/users')).status, 403);
assert.equal((await request('/admin/events')).status, 403);
assert.equal((await request('/admin/events', { method: 'POST', body: { title: 'Unauthorized' } })).status, 403);
if (process.env.TEST_ADMIN === '1') {
  const grant = spawnSync(process.execPath, ['scripts/php.mjs', 'backend/admin.php', account.email], { encoding: 'utf8', env: process.env });
  assert.equal(grant.status, 0, grant.stderr);
  assert.equal((await request('/session')).data.user.role, 'admin');
  const accounts = await request('/admin/users');
  assert.equal(accounts.status, 200);
  assert.equal(accounts.data.users[0].password_hash, undefined);
  assert.equal((await request('/admin/events', { method: 'POST', body: { title: 'Offer edit' } })).status, 404);
  console.log('Admin checks passed: account access control, password privacy, and offer editing unavailable.');
  const adminCookie = cookie, adminCsrf = csrf;
  assert.equal((await request(`/admin/users/${registration.data.user.id}/delete`, { method: 'POST', body: { confirmEmail: account.email } })).status, 409);
  cookie = ''; csrf = ''; await request('/session');
  const victim = { name: 'Deletion Test', email: `delete-${Date.now()}@example.com`, password: account.password };
  const victimRegistration = await request('/auth/register', { method: 'POST', body: victim });
  assert.equal(victimRegistration.status, 201);
  const victimId = victimRegistration.data.user.id;
  assert.equal((await request(`/admin/users/${registration.data.user.id}/delete`, { method: 'POST', body: { confirmEmail: account.email } })).status, 403);
  await request(`/challenges/${challenges[0].id}/applications`, { method: 'POST', body: { portfolioUrl: 'https://example.com', motivation: 'A test application to verify deletion removes related records.' } });
  await request(`/events/${events[0].id}/registrations`, { method: 'POST' });
  const victimCookie = cookie, victimCsrf = csrf;
  cookie = adminCookie; csrf = adminCsrf;
  const deletionPath = `/admin/users/${victimId}/delete`;
  assert.equal((await request(deletionPath, { method: 'POST', token: 'bad', body: { confirmEmail: victim.email } })).status, 403);
  assert.equal((await request(deletionPath, { method: 'POST', body: { confirmEmail: 'wrong@example.com' } })).status, 422);
  assert.equal((await request(deletionPath, { method: 'POST', body: { confirmEmail: victim.email } })).status, 200);
  assert.ok(!(await request('/admin/users')).data.users.some((user) => Number(user.id) === victimId));
  assert.equal((await request(deletionPath, { method: 'POST', body: { confirmEmail: victim.email } })).status, 404);
  cookie = victimCookie; csrf = victimCsrf;
  assert.equal((await request('/me/activity')).status, 401);
  assert.equal((await request('/auth/login', { method: 'POST', body: victim })).status, 401);
  cookie = adminCookie; csrf = adminCsrf;
  console.log('Deletion checks passed: member/admin protection, CSRF, email confirmation, deletion, stale session rejection, and login rejection.');
} 
assert.equal((await request('/auth/register', { method: 'POST', body: account })).status, 409);

const application = { portfolioUrl: 'https://example.com/portfolio', motivation: 'I have experience building accessible user interfaces and would like to contribute.' };
assert.equal((await request(`/challenges/${challenges[0].id}/applications`, { method: 'POST', body: { ...application, portfolioUrl: 'javascript:alert(1)' } })).status, 422);
assert.equal((await request('/challenges/999999/applications', { method: 'POST', body: application })).status, 404);
assert.equal((await request(`/challenges/${challenges[0].id}/applications`, { method: 'POST', body: application })).status, 201);
assert.equal((await request(`/challenges/${challenges[0].id}/applications`, { method: 'POST', body: application })).status, 409);
assert.equal((await request(`/events/${events[0].id}/registrations`, { method: 'POST' })).status, 201);
assert.equal((await request(`/events/${events[0].id}/registrations`, { method: 'POST' })).status, 409);
assert.equal((await request('/events/999999/registrations', { method: 'POST' })).status, 404);
const activity = (await request('/me/activity')).data;
assert.equal(activity.applications.length, 1);
assert.equal(activity.events.length, 1);

assert.equal((await request('/auth/logout', { method: 'POST' })).status, 200);
assert.equal((await request('/session')).data.user, null);
assert.equal((await request('/me/activity')).status, 401);
assert.equal((await request('/auth/login', { method: 'POST', body: { ...account, password: 'incorrect-password' } })).status, 401);
assert.equal((await request('/auth/login', { method: 'POST', body: account })).status, 200);
assert.equal((await request('/me/activity')).data.applications.length, 1);
await request('/auth/logout', { method: 'POST' });

// A second account must not be able to see the first account's activity.
const secondAccount = { ...account, email: `second-${Date.now()}@example.com` };
assert.equal((await request('/auth/register', { method: 'POST', body: secondAccount })).status, 201);
assert.deepEqual((await request('/me/activity')).data, { applications: [], events: [] });
await request('/auth/logout', { method: 'POST' });

for (let i = 0; i < 22; i++) {
  const result = await request('/auth/login', { method: 'POST', body: { ...account, password: 'incorrect-password' } });
  if (result.status === 429) {
    assert.ok(result.headers.get('retry-after'));
    console.log('API integration checks passed: catalog, sessions, CSRF, registration, login/logout, validation, applications, event registration, duplicates, account isolation, and rate limiting.');
    process.exit(0);
  }
}
assert.fail('Authentication rate limiting did not activate.');
