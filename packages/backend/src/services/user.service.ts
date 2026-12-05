import type pg from 'pg';

type Queryable = Pick<pg.Pool, 'query'>;

export async function ensureUserExists(
  db: Queryable,
  user: { uid: string; email?: string }
): Promise<void> {
  await db.query(
    `INSERT INTO users (id, email, auth_provider, plan_tier)
     VALUES ($1, $2, 'firebase', 'free')
     ON CONFLICT (id) DO NOTHING`,
    [user.uid, user.email ?? null]
  );
}
