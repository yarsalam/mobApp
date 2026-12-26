import {
  afterAll,
  beforeEach,
  describe,
  expect,
  it,
} from '@jest/globals';
import { DebugController } from './debug.controller';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

describe('DebugController dependency graph', () => {
  const controller = new DebugController(
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );

  const originalNodeEnv = process.env.NODE_ENV;
  const originalCwd = process.cwd();

  beforeEach(() => {
    process.env.NODE_ENV = 'test';
  });

  afterAll(() => {
    process.chdir(originalCwd);

    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('reads and parses the generated tools dependency graph', () => {
    const graphPath = path.join(
      originalCwd,
      'tools',
      'dependency-graph.json',
    );

    const expected = JSON.parse(fs.readFileSync(graphPath, 'utf8'));

    expect(controller.getDependencyGraph()).toEqual(expected);
  });

  it('returns a controlled error when the graph file is missing', () => {
    const temporaryDirectory = fs.mkdtempSync(
      path.join(os.tmpdir(), 'yarsalam-debug-graph-'),
    );

    try {
      process.chdir(temporaryDirectory);

      const result = controller.getDependencyGraph();

      expect(result).toMatchObject({
        error: expect.stringContaining('گراف هنوز ساخته نشده'),
        detail: expect.stringContaining('ENOENT'),
      });
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it('does not read the graph in production', () => {
    process.env.NODE_ENV = 'production';

    expect(controller.getDependencyGraph()).toEqual({
      error: 'این endpoint فقط در محیط dev فعال است',
    });
  });
});
