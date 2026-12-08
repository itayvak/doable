import { Pool, types, type PoolClient, type QueryResultRow } from "pg";

// Server-only. Never import this from client code.

// Return `date` and `timestamp` (without time zone) columns as strings, not
// Dates: they're wall-clock values ("2026-12-06", "2026-12-06 09:00:00"), and
// turning them into a Date would shift them by the server's time zone.
types.setTypeParser(types.builtins.DATE, (value) => value);
types.setTypeParser(types.builtins.TIMESTAMP, (value) => value);

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username          text NOT NULL,
  email             text NOT NULL,
  password_hash     text NOT NULL,
  is_admin          boolean NOT NULL DEFAULT false,
  -- Profile picture: a small image resized in the browser, or NULL.
  -- avatar_updated_at versions its URL so browsers can cache it.
  avatar            bytea CHECK (octet_length(avatar) <= 524288),
  avatar_type       text,
  avatar_updated_at timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS users_username_key ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_key ON users (lower(email));

-- id is the SHA-256 of the token in the cookie, so a leaked database can't
-- be used to log in.
CREATE TABLE IF NOT EXISTS sessions (
  id         text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sessions_user_id_idx ON sessions (user_id);

-- Each user's separate places, each with its own tasks, properties and views.
-- Which one a browser shows is kept in a cookie (see lib/workspaces.ts).
CREATE TABLE IF NOT EXISTS workspaces (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 50),
  -- A Material Symbol name, shown next to the workspace in the user menu.
  icon       text NOT NULL,
  -- Its tasks (their rows and the title in their form) are shown right to left.
  rtl_tasks  boolean NOT NULL DEFAULT false,
  position   integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS workspaces_name_key ON workspaces (user_id, lower(name));

-- Tasks have a title and a done state; everything else is a property the
-- user defines (like Notion's database fields), with values stored per task.

CREATE TABLE IF NOT EXISTS task_properties (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name       text NOT NULL CHECK (length(name) BETWEEN 1 AND 50),
  type       text NOT NULL CONSTRAINT task_properties_type_check CHECK (type IN
               ('text', 'long_text', 'number', 'boolean', 'date', 'datetime', 'select', 'multi_select', 'checklist')),
  -- A Material Symbol name, shown next to the property everywhere.
  icon       text NOT NULL,
  -- New tasks must have a value for it.
  required   boolean NOT NULL DEFAULT false,
  -- Off: the task sheet tucks its chip behind a "more" chip.
  show_in_list boolean NOT NULL DEFAULT true,
  -- Number properties: the lowest and highest value a task may have. NULL for no limit.
  min_value  double precision,
  max_value  double precision,
  -- Shown before the value on the task list's chips. NULL: the name and a colon.
  prefix     text CHECK (length(prefix) <= 50),
  -- Date and datetime properties: show "Today", "Friday", "Next Tuesday" instead of the date.
  relative_dates boolean NOT NULL DEFAULT false,
  -- The value new tasks start with, as JSON, or NULL for none. Select types: option ids.
  -- Date types: {"days": days after the task is added, "time": "HH:mm" or null}.
  default_value jsonb,
  position   integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Properties made before icons existed get their type's default icon.
ALTER TABLE task_properties ADD COLUMN IF NOT EXISTS icon text;
UPDATE task_properties SET icon = CASE type
    WHEN 'text' THEN 'notes' WHEN 'number' THEN 'tag' WHEN 'date' THEN 'calendar_today'
    WHEN 'datetime' THEN 'schedule' WHEN 'select' THEN 'arrow_drop_down_circle' ELSE 'list' END
  WHERE icon IS NULL;
ALTER TABLE task_properties ALTER COLUMN icon SET NOT NULL;
ALTER TABLE task_properties ADD COLUMN IF NOT EXISTS required boolean NOT NULL DEFAULT false;
ALTER TABLE task_properties ADD COLUMN IF NOT EXISTS show_in_list boolean NOT NULL DEFAULT true;
ALTER TABLE task_properties ADD COLUMN IF NOT EXISTS min_value double precision;
ALTER TABLE task_properties ADD COLUMN IF NOT EXISTS max_value double precision;
ALTER TABLE task_properties ADD COLUMN IF NOT EXISTS prefix text CHECK (length(prefix) <= 50);
ALTER TABLE task_properties ADD COLUMN IF NOT EXISTS relative_dates boolean NOT NULL DEFAULT false;
ALTER TABLE task_properties ADD COLUMN IF NOT EXISTS default_value jsonb;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'task_properties_range_check') THEN
    ALTER TABLE task_properties ADD CONSTRAINT task_properties_range_check
      CHECK (min_value <= max_value);
  END IF;
END $$;
-- Databases from before long_text, boolean or checklist existed have an older list of types.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'task_properties_type_check'
                    AND pg_get_constraintdef(oid) LIKE '%checklist%') THEN
    ALTER TABLE task_properties DROP CONSTRAINT IF EXISTS task_properties_type_check;
    ALTER TABLE task_properties ADD CONSTRAINT task_properties_type_check CHECK (type IN
      ('text', 'long_text', 'number', 'boolean', 'date', 'datetime', 'select', 'multi_select', 'checklist'));
  END IF;
END $$;

-- The choices of a select or multi_select property.
CREATE TABLE IF NOT EXISTS task_property_options (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES task_properties(id) ON DELETE CASCADE,
  label       text NOT NULL CHECK (length(label) BETWEEN 1 AND 50),
  color       text NOT NULL,
  position    integer NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS task_property_options_label_key
  ON task_property_options (property_id, lower(label));

CREATE TABLE IF NOT EXISTS tasks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  title        text NOT NULL CHECK (length(title) BETWEEN 1 AND 500),
  completed_at timestamptz,
  -- Set when deleted, so the delete can be undone; purged after a day.
  deleted_at   timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

-- Text, number, boolean, date and datetime values: one row per task and
-- property, using the column for the property's type. No row means no value.
CREATE TABLE IF NOT EXISTS task_values (
  task_id        uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  property_id    uuid NOT NULL REFERENCES task_properties(id) ON DELETE CASCADE,
  text_value     text,
  number_value   double precision,
  date_value     date,
  -- Wall-clock time ("tomorrow 9am"), so no time zone.
  datetime_value timestamp,
  boolean_value  boolean,
  PRIMARY KEY (task_id, property_id),
  CONSTRAINT task_values_check CHECK
    (num_nonnulls(text_value, number_value, date_value, datetime_value, boolean_value) = 1)
);
ALTER TABLE task_values ADD COLUMN IF NOT EXISTS boolean_value boolean;
-- Databases from before boolean existed don't count it as a value.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'task_values_check'
                    AND pg_get_constraintdef(oid) LIKE '%boolean_value%') THEN
    ALTER TABLE task_values DROP CONSTRAINT IF EXISTS task_values_check;
    ALTER TABLE task_values ADD CONSTRAINT task_values_check CHECK
      (num_nonnulls(text_value, number_value, date_value, datetime_value, boolean_value) = 1);
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS task_values_property_id_idx ON task_values (property_id);

-- Select and multi_select values: one row per chosen option.
CREATE TABLE IF NOT EXISTS task_option_values (
  task_id     uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES task_properties(id) ON DELETE CASCADE,
  option_id   uuid NOT NULL REFERENCES task_property_options(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, property_id, option_id)
);
CREATE INDEX IF NOT EXISTS task_option_values_property_id_idx ON task_option_values (property_id);
CREATE INDEX IF NOT EXISTS task_option_values_option_id_idx ON task_option_values (option_id);

-- Checklist values: the items of a task's list, like subtasks, in order.
CREATE TABLE IF NOT EXISTS task_checklist_items (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id     uuid NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  property_id uuid NOT NULL REFERENCES task_properties(id) ON DELETE CASCADE,
  text        text NOT NULL CHECK (length(text) BETWEEN 1 AND 500),
  done        boolean NOT NULL DEFAULT false,
  position    integer NOT NULL
);
CREATE INDEX IF NOT EXISTS task_checklist_items_task_id_idx
  ON task_checklist_items (task_id, property_id, position);
CREATE INDEX IF NOT EXISTS task_checklist_items_property_id_idx
  ON task_checklist_items (property_id);

-- Saved task lists, shown in the sidebar. filters and sorts are the filter and
-- sort dialogs' rules as JSON (see lib/filters.ts and lib/sorting.ts); rules
-- of deleted properties stay in them and are ignored.
CREATE TABLE IF NOT EXISTS task_views (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id   uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name           text NOT NULL CHECK (length(name) BETWEEN 1 AND 50),
  icon           text NOT NULL,
  filters        jsonb NOT NULL DEFAULT '[]',
  sorts          jsonb NOT NULL DEFAULT '[]',
  show_completed boolean NOT NULL DEFAULT false,
  position       integer NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now()
);
-- The property whose values group the view's tasks, or NULL for one list.
ALTER TABLE task_views ADD COLUMN IF NOT EXISTS group_by uuid
  REFERENCES task_properties(id) ON DELETE SET NULL;
-- When grouped: whether tasks without a value are shown, in an "Unset" group.
ALTER TABLE task_views ADD COLUMN IF NOT EXISTS unset_group boolean NOT NULL DEFAULT true;
-- When grouped by a select or checkbox: every option's group shows, even with no tasks.
ALTER TABLE task_views ADD COLUMN IF NOT EXISTS show_empty_groups boolean NOT NULL DEFAULT false;
-- With show_empty_groups: the groups (by key, see lib/grouping.ts) that still only show with tasks.
ALTER TABLE task_views ADD COLUMN IF NOT EXISTS empty_group_exceptions jsonb NOT NULL DEFAULT '[]';
-- The sidebar shows how many tasks the view has.
ALTER TABLE task_views ADD COLUMN IF NOT EXISTS show_count boolean NOT NULL DEFAULT false;
-- 'list', or 'board': a column per group (it's always grouped).
ALTER TABLE task_views ADD COLUMN IF NOT EXISTS layout text NOT NULL DEFAULT 'list'
  CHECK (layout IN ('list', 'board'));

-- Databases from before workspaces have properties, tasks and views per user:
-- each user gets a "Personal" workspace, and everything of theirs moves into it.
-- Dropping user_id drops the indexes on it too; they're made again below.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema = current_schema() AND table_name = 'tasks'
                AND column_name = 'user_id') THEN
    INSERT INTO workspaces (user_id, name, icon, position)
      SELECT u.id, 'Personal', 'home', 0 FROM users u
       WHERE NOT EXISTS (SELECT 1 FROM workspaces w WHERE w.user_id = u.id);

    ALTER TABLE task_properties ADD COLUMN IF NOT EXISTS workspace_id uuid
      REFERENCES workspaces(id) ON DELETE CASCADE;
    UPDATE task_properties t SET workspace_id = w.id
      FROM workspaces w WHERE w.user_id = t.user_id AND w.position = 0;
    ALTER TABLE task_properties ALTER COLUMN workspace_id SET NOT NULL;
    ALTER TABLE task_properties DROP COLUMN user_id;

    ALTER TABLE tasks ADD COLUMN IF NOT EXISTS workspace_id uuid
      REFERENCES workspaces(id) ON DELETE CASCADE;
    UPDATE tasks t SET workspace_id = w.id
      FROM workspaces w WHERE w.user_id = t.user_id AND w.position = 0;
    ALTER TABLE tasks ALTER COLUMN workspace_id SET NOT NULL;
    ALTER TABLE tasks DROP COLUMN user_id;

    ALTER TABLE task_views ADD COLUMN IF NOT EXISTS workspace_id uuid
      REFERENCES workspaces(id) ON DELETE CASCADE;
    UPDATE task_views t SET workspace_id = w.id
      FROM workspaces w WHERE w.user_id = t.user_id AND w.position = 0;
    ALTER TABLE task_views ALTER COLUMN workspace_id SET NOT NULL;
    ALTER TABLE task_views DROP COLUMN user_id;
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS task_properties_name_key
  ON task_properties (workspace_id, lower(name));
CREATE INDEX IF NOT EXISTS tasks_workspace_id_idx ON tasks (workspace_id, created_at);
CREATE INDEX IF NOT EXISTS task_views_workspace_id_idx ON task_views (workspace_id, position);
`;

const globalForDb = globalThis as unknown as {
  doablePool?: Pool;
  doableSchema?: Promise<void>;
};

function getPool() {
  if (!globalForDb.doablePool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        "DATABASE_URL is not set. Copy .env.example to .env, or set it in the container.",
      );
    }
    globalForDb.doablePool = new Pool({ connectionString, max: 10 });
  }
  return globalForDb.doablePool;
}

/** Creates the tables once per process. Safe to run from several instances at once. */
export function ensureSchema() {
  globalForDb.doableSchema ??= (async () => {
    const client = await getPool().connect();
    try {
      await client.query("SELECT pg_advisory_lock(hashtext('doable_schema'))");
      await client.query(SCHEMA);
    } finally {
      await client.query("SELECT pg_advisory_unlock(hashtext('doable_schema'))").catch(() => {});
      client.release();
    }
  })().catch((error) => {
    // Let the next query try again, e.g. once the database is up.
    globalForDb.doableSchema = undefined;
    throw error;
  });
  return globalForDb.doableSchema;
}

export async function query<T extends QueryResultRow>(text: string, params: unknown[] = []) {
  await ensureSchema();
  return getPool().query<T>(text, params);
}

/** Runs `fn` in a transaction, rolling back if it throws. */
export async function transaction<T>(fn: (client: PoolClient) => Promise<T>) {
  await ensureSchema();
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

/** True for a Postgres unique-constraint error on the given index. */
export function isUniqueViolation(error: unknown, constraint: string) {
  const e = error as { code?: string; constraint?: string };
  return e?.code === "23505" && e.constraint === constraint;
}
