import { describe, it } from 'node:test';
import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { ApnoSaathStack } from '../lib/apno-saath-stack.js';
import { STAGE_CONFIGS } from '../lib/config.js';

describe('ApnoSaathStack CDK Assertions', () => {
  it('provisions encrypted DynamoDB, Cognito groups, Step Functions, WAF, and CloudWatch alarms', () => {
    const app = new cdk.App();
    const stack = new ApnoSaathStack(app, 'TestStack', {
      config: STAGE_CONFIGS.prod,
      useInlineCodeForTest: true,
    });
    const template = Template.fromStack(stack);

    template.hasResourceProperties('AWS::KMS::Key', {
      EnableKeyRotation: true,
    });

    template.hasResourceProperties('AWS::DynamoDB::Table', {
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
      TimeToLiveSpecification: { AttributeName: 'ttlEpoch', Enabled: true },
    });

    for (const role of ['client', 'family', 'volunteer', 'admin']) {
      template.hasResourceProperties('AWS::Cognito::UserPoolGroup', {
        GroupName: role,
      });
    }

    template.resourceCountIs('AWS::StepFunctions::StateMachine', 1);
    template.hasResourceProperties('AWS::WAFv2::WebACL', {
      Rules: Match.arrayWith([
        Match.objectLike({ Name: 'RateLimitRule' }),
        Match.objectLike({ Name: 'AWSManagedRulesCommonRuleSet' }),
      ]),
    });
    template.resourceCountIs('AWS::CloudWatch::Alarm', 2);
  });
});
