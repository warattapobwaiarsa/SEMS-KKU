export type KkuSsoEnvironment = 'uat' | 'production';

export interface KkuSsoConfig {
  environment: KkuSsoEnvironment;
  webBaseUrl: string;
  apiBaseUrl: string;
  appId: string;
  clientId: string;
  clientSecret: string;
  redirectUrl: string;
}

export interface KkuSsoPublicConfig {
  enabled: boolean;
  loginUrl: string | null;
  logoutUrl: string | null;
}

const ENDPOINTS: Record<
  KkuSsoEnvironment,
  { webBaseUrl: string; apiBaseUrl: string }
> = {
  uat: {
    webBaseUrl: 'https://sso-uat-web.kku.ac.th',
    apiBaseUrl: 'https://sso-uat-api.kku.ac.th',
  },
  production: {
    webBaseUrl: 'https://ssonext.kku.ac.th',
    apiBaseUrl: 'https://ssonext-api.kku.ac.th',
  },
};

/**
 * อ่านระยะการเชื่อมต่อจาก env: ค่า 'production' เท่านั้นจึงใช้ Production
 * ค่าอื่นหรือไม่ตั้งค่าจะใช้ UAT เพื่อความปลอดภัย
 */
export function resolveKkuSsoEnvironment(): KkuSsoEnvironment {
  return process.env.KKU_SSO_ENV?.trim().toLowerCase() === 'production'
    ? 'production'
    : 'uat';
}

/**
 * คืนค่า config สำหรับเรียก KKU SSO API หรือ null เมื่อยังตั้งค่าไม่ครบ
 */
export function getKkuSsoConfig(): KkuSsoConfig | null {
  const environment = resolveKkuSsoEnvironment();
  const appId = process.env.KKU_SSO_APP_ID?.trim() ?? '';
  const clientId = process.env.KKU_SSO_CLIENT_ID?.trim() ?? '';
  const clientSecret = process.env.KKU_SSO_CLIENT_SECRET?.trim() ?? '';
  const redirectUrl = process.env.KKU_SSO_REDIRECT_URL?.trim() ?? '';

  if (!appId || !clientId || !clientSecret || !redirectUrl) {
    return null;
  }

  return {
    environment,
    webBaseUrl: ENDPOINTS[environment].webBaseUrl,
    apiBaseUrl: ENDPOINTS[environment].apiBaseUrl,
    appId,
    clientId,
    clientSecret,
    redirectUrl,
  };
}

/**
 * ข้อมูลสาธารณะสำหรับ frontend (ไม่มี client secret)
 */
export function getKkuSsoPublicConfig(): KkuSsoPublicConfig {
  const config = getKkuSsoConfig();
  if (!config) {
    return { enabled: false, loginUrl: null, logoutUrl: null };
  }

  const app = encodeURIComponent(config.appId);
  return {
    enabled: true,
    loginUrl: `${config.webBaseUrl}/login?app=${app}`,
    logoutUrl: `${config.webBaseUrl}/logout?app=${app}`,
  };
}
