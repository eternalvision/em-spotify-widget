import { describe, expect, it } from 'vitest';
import { parseArguments } from './arguments.ts';

describe('parseArguments', () => {
  it('reads the command, values and flags', () => {
    const { command, values } = parseArguments(['capture', '--build', '3x', '--no-shots']);
    expect(command).toBe('capture');
    expect(values.get('build')).toBe('3x');
    expect(values.get('no-shots')).toBe('true');
  });

  it('keeps an empty value as an empty value, not as a flag', () => {
    const { values } = parseArguments(['capture', '--sheets', '', '--build', '2x']);
    expect(values.get('sheets')).toBe('');
    expect(values.get('build')).toBe('2x');
  });
});
