import * as cdk from 'aws-cdk-lib';
import { ApnoSaathStack } from '../lib/apno-saath-stack.js';
import { STAGE_CONFIGS, type AppStage } from '../lib/config.js';

const app = new cdk.App();
const targetStage = app.node.tryGetContext('stage') as AppStage | undefined;
const stages: AppStage[] = targetStage ? [targetStage] : ['dev', 'staging', 'prod'];

for (const stage of stages) {
  const config = STAGE_CONFIGS[stage];
  new ApnoSaathStack(app, `ApnoSaath-${stage}`, {
    config,
    env: {
      account: process.env.CDK_DEFAULT_ACCOUNT ?? '111111111111',
      region: config.region,
    },
    description: `Apno Saath (${stage}) - Serverless Elder Help & Volunteer Dispatch Platform`,
  });
}
