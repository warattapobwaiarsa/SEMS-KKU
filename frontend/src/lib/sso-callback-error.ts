export type SsoCallbackReason =
  | 'deactivated'
  | 'not_found'
  | 'domain_not_allowed'
  | 'not_configured'
  | 'unavailable'
  | 'rate_limited'
  | 'sso_error';

/**
 * แปลง errorCode จาก POST /auth/sso/callback เป็น reason สำหรับหน้า /login
 */
export function getSsoCallbackReason(errorCode?: string): SsoCallbackReason {
  switch (errorCode) {
    case 'ACCOUNT_DEACTIVATED':
      return 'deactivated';
    case 'ACCOUNT_NOT_FOUND':
      return 'not_found';
    case 'SSO_EMAIL_NOT_ALLOWED':
      return 'domain_not_allowed';
    case 'SSO_PROVIDER_NOT_CONFIGURED':
      return 'not_configured';
    case 'SSO_UNAVAILABLE':
      return 'unavailable';
    case 'RATE_LIMITED':
      return 'rate_limited';
    default:
      return 'sso_error';
  }
}
