const BASE_URL = process.env.SMOKE_BASE_URL ?? 'http://localhost:3000';

async function expectStatus(res: Response, expected: number, label: string) {
  if (res.status !== expected) {
    throw new Error(`${label}: expected status ${expected}, got ${res.status}`);
  }
}

async function main() {
  const health = await fetch(`${BASE_URL}/health`);
  await expectStatus(health, 200, 'GET /health');

  const created = await fetch(`${BASE_URL}/tasks`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'write ship log' }),
  });
  await expectStatus(created, 201, 'POST /tasks');
  const task = (await created.json()) as { id: number; title: string; done: boolean };
  if (task.title !== 'write ship log' || task.done !== false) {
    throw new Error(`POST /tasks: unexpected body ${JSON.stringify(task)}`);
  }

  const listMiss = await fetch(`${BASE_URL}/tasks`);
  await expectStatus(listMiss, 200, 'GET /tasks (miss)');

  const listHit = await fetch(`${BASE_URL}/tasks`);
  await expectStatus(listHit, 200, 'GET /tasks (hit)');
  if (listHit.headers.get('x-cache') !== 'hit') {
    throw new Error('GET /tasks: expected second call to be a cache hit');
  }

  const patched = await fetch(`${BASE_URL}/tasks/${task.id}`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ done: true }),
  });
  await expectStatus(patched, 200, 'PATCH /tasks/:id');
  const patchedTask = (await patched.json()) as { done: boolean };
  if (patchedTask.done !== true) {
    throw new Error('PATCH /tasks/:id: done was not updated');
  }

  const listAfterWrite = await fetch(`${BASE_URL}/tasks`);
  if (listAfterWrite.headers.get('x-cache') !== 'miss') {
    throw new Error('GET /tasks: cache should be invalidated after a write');
  }

  const deleted = await fetch(`${BASE_URL}/tasks/${task.id}`, { method: 'DELETE' });
  await expectStatus(deleted, 204, 'DELETE /tasks/:id');

  const missing = await fetch(`${BASE_URL}/tasks/${task.id}`);
  await expectStatus(missing, 404, 'GET /tasks/:id after delete');

  console.log('All smoke tests passed.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
