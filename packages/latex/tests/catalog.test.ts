import { describe, it, expect } from 'vitest';
import {
  findCommand,
  findEnvironment,
  searchCatalog,
  getKnownCommands,
  getKnownEnvironments,
} from '../src/catalog/index.js';

describe('LaTeX Command & Environment Catalog', () => {
  it('finds commands by name with and without backslash', () => {
    const cmd1 = findCommand('section');
    const cmd2 = findCommand('\\section');
    expect(cmd1).toBeDefined();
    expect(cmd1?.name).toBe('section');
    expect(cmd1?.category).toBe('structure');
    expect(cmd2).toEqual(cmd1);
  });

  it('finds environments by name', () => {
    const env = findEnvironment('equation');
    expect(env).toBeDefined();
    expect(env?.name).toBe('equation');
    expect(env?.mathMode).toBe(true);
  });

  it('searches catalog by query and filters by category', () => {
    const mathResults = searchCatalog('sum', { category: 'math' });
    expect(mathResults.some((r) => r.name === 'sum')).toBe(true);

    const allMath = searchCatalog('', { category: 'math' });
    expect(allMath.length).toBeGreaterThan(0);
  });

  it('lists known commands and environments', () => {
    expect(getKnownCommands().length).toBeGreaterThan(10);
    expect(getKnownEnvironments().length).toBeGreaterThan(5);
  });
});

