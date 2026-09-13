import type { FastifyInstance } from 'fastify';
import { pool } from './db.js';
import { getCachedTasks, setCachedTasks, invalidateTasksCache } from './redis.js';

interface CreateTaskBody {
  title?: unknown;
}

interface UpdateTaskBody {
  title?: unknown;
  done?: unknown;
}

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/tasks', async (_request, reply) => {
    const cached = await getCachedTasks();
    if (cached) {
      reply.header('x-cache', 'hit');
      return reply.type('application/json').send(cached);
    }

    const { rows } = await pool.query('SELECT * FROM tasks ORDER BY id DESC');
    const payload = JSON.stringify(rows);
    await setCachedTasks(payload);
    reply.header('x-cache', 'miss');
    return reply.type('application/json').send(payload);
  });

  app.get<{ Params: { id: string } }>('/tasks/:id', async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) {
      return reply.code(400).send({ error: 'id must be an integer' });
    }
    const { rows } = await pool.query('SELECT * FROM tasks WHERE id = $1', [id]);
    if (rows.length === 0) {
      return reply.code(404).send({ error: 'not found' });
    }
    return rows[0];
  });

  app.post<{ Body: CreateTaskBody }>('/tasks', async (request, reply) => {
    const { title } = request.body ?? {};
    if (typeof title !== 'string' || title.trim().length === 0) {
      return reply.code(400).send({ error: 'title is required' });
    }
    const { rows } = await pool.query(
      'INSERT INTO tasks (title) VALUES ($1) RETURNING *',
      [title.trim()],
    );
    await invalidateTasksCache();
    return reply.code(201).send(rows[0]);
  });

  app.patch<{ Params: { id: string }; Body: UpdateTaskBody }>(
    '/tasks/:id',
    async (request, reply) => {
      const id = Number(request.params.id);
      if (!Number.isInteger(id)) {
        return reply.code(400).send({ error: 'id must be an integer' });
      }
      const { title, done } = request.body ?? {};
      if (title === undefined && done === undefined) {
        return reply.code(400).send({ error: 'nothing to update' });
      }
      const { rows } = await pool.query(
        `UPDATE tasks SET
           title = COALESCE($2, title),
           done = COALESCE($3, done)
         WHERE id = $1
         RETURNING *`,
        [id, typeof title === 'string' ? title : null, typeof done === 'boolean' ? done : null],
      );
      if (rows.length === 0) {
        return reply.code(404).send({ error: 'not found' });
      }
      await invalidateTasksCache();
      return rows[0];
    },
  );

  app.delete<{ Params: { id: string } }>('/tasks/:id', async (request, reply) => {
    const id = Number(request.params.id);
    if (!Number.isInteger(id)) {
      return reply.code(400).send({ error: 'id must be an integer' });
    }
    const { rowCount } = await pool.query('DELETE FROM tasks WHERE id = $1', [id]);
    if (rowCount === 0) {
      return reply.code(404).send({ error: 'not found' });
    }
    await invalidateTasksCache();
    return reply.code(204).send();
  });
}
