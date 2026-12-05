// The highest migration number this build was made for. Every response carries x-almash-schema with it and
// GET /api/health compares it with the database's. tests/unit/schema-marker.test.ts fails until it matches db/migrations.

export const SCHEMA_MARKER = '0070';
