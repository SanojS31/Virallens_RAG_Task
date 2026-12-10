CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  name text NOT NULL,
  file bytea NOT NULL,
  status text NOT NULL DEFAULT 'queued'
    CHECK (status IN ('queued','processing','ready','failed')),
  error text,
  replaces_id uuid REFERENCES documents ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);

CREATE TABLE chunks (
  id bigserial PRIMARY KEY,
  document_id uuid NOT NULL,
  user_id uuid NOT NULL,
  page int NOT NULL,
  content text NOT NULL,
  embedding vector(768) NOT NULL,
  FOREIGN KEY (document_id, user_id)
    REFERENCES documents (id, user_id) ON DELETE CASCADE
);
CREATE INDEX ON chunks (user_id);

CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user','assistant')),
  content text NOT NULL,
  citations jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE message_sources (
  message_id uuid REFERENCES messages ON DELETE CASCADE,
  document_id uuid REFERENCES documents ON DELETE CASCADE,
  PRIMARY KEY (message_id, document_id)
);CREATE UNIQUE INDEX ON documents (replaces_id);
