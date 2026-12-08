import createConfig from '@termlnk/shared/vitest';

// Specs boot real http servers: happy-dom's fetch blocks 127.0.0.1 as cross-origin, and
// parallel files risk EADDRINUSE in the shared random port range.
export default createConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
  },
});
