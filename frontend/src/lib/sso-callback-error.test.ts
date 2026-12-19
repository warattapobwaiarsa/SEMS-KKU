import { describe, expect, it } from 'vitest';
import { getSsoCallbackReason } from './sso-callback-error';

describe('getSsoCallbackReason', () => {
  it.each([
    ['ACCOUNT_DEACTIVATED', 'deactivated'],
    ['ACCOUNT_NOT_FOUND', 'not_found'],
    ['SSO_EMAIL_NOT_ALLOWED', 'domain_not_allowed'],
    ['SSO_PROVIDER_NOT_CONFIGURED', 'not_configured'],
    ['SSO_UNAVAILABLE', 'unavailable'],
    ['RATE_LIMITED', 'rate_limited'],
    ['SSO_AUTH_FAILED', 'sso_error'],
    [undefined, 'sso_error'],
  ])('maps %s to %s', (errorCode, expected) => {
    expect(getSsoCallbackReason(errorCode)).toBe(expected);
  });
});
