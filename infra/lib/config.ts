export type AppStage = 'dev' | 'staging' | 'prod';

export interface StageConfig {
  stage: AppStage;
  region: string;
  countryCode: string;
  removalRetain: boolean;
  wafRateLimitPer5Min: number;
  googleOAuthClientIdParam: string;
  callbackUrls: string[];
  logoutUrls: string[];
}

export const STAGE_CONFIGS: Record<AppStage, StageConfig> = {
  dev: {
    stage: 'dev',
    region: process.env.CDK_DEFAULT_REGION ?? 'ap-south-1',
    countryCode: 'IN',
    removalRetain: false,
    wafRateLimitPer5Min: 3000,
    googleOAuthClientIdParam: '/apno-saath/dev/google-oauth-client-id',
    callbackUrls: ['http://localhost:3000/auth/callback', 'https://dev.apnosaath.example.com/auth/callback'],
    logoutUrls: ['http://localhost:3000', 'https://dev.apnosaath.example.com'],
  },
  staging: {
    stage: 'staging',
    region: process.env.CDK_DEFAULT_REGION ?? 'ap-south-1',
    countryCode: 'IN',
    removalRetain: false,
    wafRateLimitPer5Min: 2000,
    googleOAuthClientIdParam: '/apno-saath/staging/google-oauth-client-id',
    callbackUrls: ['https://staging.apnosaath.example.com/auth/callback'],
    logoutUrls: ['https://staging.apnosaath.example.com'],
  },
  prod: {
    stage: 'prod',
    region: process.env.CDK_DEFAULT_REGION ?? 'ap-south-1',
    countryCode: 'IN',
    removalRetain: true,
    wafRateLimitPer5Min: 1500,
    googleOAuthClientIdParam: '/apno-saath/prod/google-oauth-client-id',
    callbackUrls: ['https://app.apnosaath.example.com/auth/callback'],
    logoutUrls: ['https://app.apnosaath.example.com'],
  },
};
