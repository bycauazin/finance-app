-- Wish list categories reuse the categories table. Postgres cannot use a new
-- enum value in the same transaction that adds it, so this stays on its own.
ALTER TYPE "CategoryKind" ADD VALUE 'WISH';
