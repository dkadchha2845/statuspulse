import { describe, expect, it } from 'vitest';
import {
  EMPTY_MONITOR_FORM,
  getDisplayStatus,
  mapServerFieldErrors,
  toFormValues,
  toMonitorPayload,
  validateMonitorForm,
} from './monitor.js';

const validForm = {
  ...EMPTY_MONITOR_FORM,
  name: 'My API',
  url: 'https://api.example.com/health',
};

describe('validateMonitorForm', () => {
  it('accepts a valid form', () => {
    expect(validateMonitorForm(validForm)).toEqual({});
  });

  it('requires a name and a URL', () => {
    const errors = validateMonitorForm(EMPTY_MONITOR_FORM);
    expect(errors.name).toBe('Name is required');
    expect(errors.url).toBe('URL is required');
  });

  it('treats a name of only spaces as empty', () => {
    expect(validateMonitorForm({ ...validForm, name: '   ' }).name).toBe('Name is required');
  });

  it.each(['example.com', 'ftp://example.com', 'javascript:alert(1)', 'http://'])(
    'rejects %s as a URL',
    (url) => {
      expect(validateMonitorForm({ ...validForm, url }).url).toMatch(/valid http/);
    },
  );

  it.each(['0', '31', '2.5', 'abc', ''])('rejects a timeout of "%s" seconds', (timeoutSeconds) => {
    expect(validateMonitorForm({ ...validForm, timeoutSeconds }).timeoutSeconds).toBeDefined();
  });

  it('accepts timeouts from 1 to 30 seconds', () => {
    expect(validateMonitorForm({ ...validForm, timeoutSeconds: '1' })).toEqual({});
    expect(validateMonitorForm({ ...validForm, timeoutSeconds: '30' })).toEqual({});
  });

  it('accepts an empty expected status but not an impossible one', () => {
    expect(validateMonitorForm({ ...validForm, expectedStatus: '' })).toEqual({});
    expect(validateMonitorForm({ ...validForm, expectedStatus: '404' })).toEqual({});
    expect(
      validateMonitorForm({ ...validForm, expectedStatus: '99' }).expectedStatus,
    ).toBeDefined();
    expect(
      validateMonitorForm({ ...validForm, expectedStatus: '600' }).expectedStatus,
    ).toBeDefined();
  });
});

describe('toMonitorPayload / toFormValues', () => {
  it('converts form strings to the numbers the API expects', () => {
    expect(
      toMonitorPayload({
        ...validForm,
        name: '  My API ',
        timeoutSeconds: '15',
        expectedStatus: '',
      }),
    ).toEqual({
      name: 'My API',
      url: 'https://api.example.com/health',
      method: 'GET',
      intervalMinutes: 5,
      timeoutMs: 15_000,
      expectedStatus: null,
    });
  });

  it('round-trips a monitor through the form without changes', () => {
    const monitor = {
      name: 'Shop',
      url: 'https://shop.example.com',
      method: 'HEAD',
      intervalMinutes: 15,
      timeoutMs: 5000,
      expectedStatus: 204,
    };
    expect(toMonitorPayload(toFormValues(monitor))).toEqual(monitor);
  });
});

describe('mapServerFieldErrors', () => {
  it('maps API field names to form field names', () => {
    expect(
      mapServerFieldErrors([
        { field: 'timeoutMs', message: 'Too large' },
        { field: 'url', message: 'Private addresses are not allowed' },
      ]),
    ).toEqual({ timeoutSeconds: 'Too large', url: 'Private addresses are not allowed' });
  });

  it('keeps the first message when a field has several', () => {
    expect(
      mapServerFieldErrors([
        { field: 'url', message: 'first' },
        { field: 'url', message: 'second' },
      ]),
    ).toEqual({ url: 'first' });
  });

  it('handles a missing details list', () => {
    expect(mapServerFieldErrors(undefined)).toEqual({});
  });
});

describe('getDisplayStatus', () => {
  it('shows paused monitors as paused whatever their last status', () => {
    expect(getDisplayStatus({ isActive: false, status: 'down' })).toBe('paused');
    expect(getDisplayStatus({ isActive: true, status: 'down' })).toBe('down');
  });
});
