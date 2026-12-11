// Runs in every test worker before any module is imported, so config reads these values.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://shelfspace:shelfspace@localhost:5432/shelfspace_test';
process.env.JWT_ACCESS_SECRET = 'test-only-jwt-secret-that-is-at-least-32-characters';
process.env.JWT_ISSUER = 'shelfspace-test';
process.env.APP_ORIGIN = 'http://localhost:3000';
process.env.AUTH_RATE_LIMIT_MAX = '5';
process.env.AUTH_RATE_LIMIT_WINDOW_SECONDS = '60';
process.env.DEMO_ENABLED = 'true';
process.env.DEMO_TTL_HOURS = '24';
process.env.DEMO_MAX_ACTIVE = '3';
process.env.DEMO_RATE_LIMIT_MAX = '3';
process.env.DEMO_RATE_LIMIT_WINDOW_SECONDS = '3600';
