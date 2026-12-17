import { describe, expect, it } from 'vitest';
import { getPostLoginPath } from './redirect.js';

describe('getPostLoginPath', () => {
  it('returns the page the user originally asked for, with its query string', () => {
    const location = { state: { from: { pathname: '/incidents', search: '?status=open' } } };
    expect(getPostLoginPath(location)).toBe('/incidents?status=open');
  });

  it('falls back to the dashboard', () => {
    expect(getPostLoginPath({ state: null })).toBe('/');
    expect(getPostLoginPath({})).toBe('/');
  });

  it('never sends the user back to the login page', () => {
    expect(getPostLoginPath({ state: { from: { pathname: '/login' } } })).toBe('/');
  });
});
