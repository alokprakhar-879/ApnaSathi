import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager';

const cache = new Map<string, { value: Record<string, string>; expiresAt: number }>();
let client: SecretsManagerClient | null = null;

function getClient(): SecretsManagerClient {
  if (!client) {
    client = new SecretsManagerClient({ region: process.env.AWS_REGION ?? 'ap-south-1' });
  }
  return client;
}

export async function getSecretJson(secretArnEnvVar: string): Promise<Record<string, string>> {
  const arn = process.env[secretArnEnvVar];
  if (!arn) {
    return {};
  }

  const now = Date.now();
  const cached = cache.get(arn);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const res = await getClient().send(new GetSecretValueCommand({ SecretId: arn }));
  const parsed = res.SecretString ? (JSON.parse(res.SecretString) as Record<string, string>) : {};
  cache.set(arn, { value: parsed, expiresAt: now + 5 * 60 * 1000 });
  return parsed;
}
