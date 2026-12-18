import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as cdk from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { WebSocketLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as cloudtrail from 'aws-cdk-lib/aws-cloudtrail';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import * as tasks from 'aws-cdk-lib/aws-stepfunctions-tasks';
import * as wafv2 from 'aws-cdk-lib/aws-wafv2';
import type { Construct } from 'constructs';
import type { StageConfig } from './config.js';

export interface ApnoSaathStackProps extends cdk.StackProps {
  config: StageConfig;
  lambdaAssetPath?: string;
  useInlineCodeForTest?: boolean;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export class ApnoSaathStack extends cdk.Stack {
  public readonly restApiUrl: cdk.CfnOutput;
  public readonly wsApiUrl: cdk.CfnOutput;
  public readonly userPoolId: cdk.CfnOutput;

  constructor(scope: Construct, id: string, props: ApnoSaathStackProps) {
    super(scope, id, props);

    const { config } = props;
    const prefix = `apno-saath-${config.stage}`;
    const removalPolicy = config.removalRetain
      ? cdk.RemovalPolicy.RETAIN
      : cdk.RemovalPolicy.DESTROY;

    // 1. KMS CMK for encryption at rest (DynamoDB, S3, SNS, CloudTrail)
    const masterKey = new kms.Key(this, 'MasterKey', {
      alias: `alias/${prefix}-master`,
      enableKeyRotation: true,
      removalPolicy,
    });

    // 2. Secrets Manager placeholders (values populated post-deploy, never in code)
    const googleMapsSecret = new secretsmanager.Secret(this, 'GoogleMapsSecret', {
      secretName: `apno-saath/${config.stage}/google-maps`,
      encryptionKey: masterKey,
      description: 'Google Maps Platform server key (Geocoding, Places, Routes API)',
    });

    const razorpaySecret = new secretsmanager.Secret(this, 'RazorpaySecret', {
      secretName: `apno-saath/${config.stage}/razorpay`,
      encryptionKey: masterKey,
      description: 'Razorpay keyId, keySecret and webhookSecret for India UPI/Cards',
    });

    const stripeSecret = new secretsmanager.Secret(this, 'StripeSecret', {
      secretName: `apno-saath/${config.stage}/stripe`,
      encryptionKey: masterKey,
      description: 'Stripe secretKey and webhookSecret for global payments',
    });

    const voiceProxySecret = new secretsmanager.Secret(this, 'VoiceProxySecret', {
      secretName: `apno-saath/${config.stage}/voice-proxy`,
      encryptionKey: masterKey,
      description: 'Exotel / Twilio masked calling credentials',
    });

    // 3. Encrypted S3 buckets (ID docs, selfies, receipts, audit archive)
    const documentsBucket = new s3.Bucket(this, 'DocumentsBucket', {
      bucketName: `${prefix}-docs-${this.account}-${this.region}`,
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: masterKey,
      enforceSSL: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      versioned: config.removalRetain,
      removalPolicy,
      autoDeleteObjects: !config.removalRetain,
      lifecycleRules: [
        {
          id: 'TransitionToIA',
          transitions: [{ storageClass: s3.StorageClass.INFREQUENT_ACCESS, transitionAfter: cdk.Duration.days(90) }],
        },
      ],
    });

    const cloudTrailBucket = new s3.Bucket(this, 'CloudTrailBucket', {
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: masterKey,
      enforceSSL: true,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      removalPolicy,
      autoDeleteObjects: !config.removalRetain,
    });

    new cloudtrail.Trail(this, 'AuditTrail', {
      trailName: `${prefix}-trail`,
      bucket: cloudTrailBucket,
      encryptionKey: masterKey,
      isMultiRegionTrail: false,
      includeGlobalServiceEvents: true,
    });

    // 4. DynamoDB Single Table + GSIs
    const mainTable = new dynamodb.Table(this, 'MainTable', {
      tableName: `${prefix}-main`,
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.CUSTOMER_MANAGED,
      encryptionKey: masterKey,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      timeToLiveAttribute: 'ttlEpoch',
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
      removalPolicy,
    });

    mainTable.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
    });
    mainTable.addGlobalSecondaryIndex({
      indexName: 'GSI2',
      partitionKey: { name: 'GSI2PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI2SK', type: dynamodb.AttributeType.STRING },
    });
    mainTable.addGlobalSecondaryIndex({
      indexName: 'GSI3',
      partitionKey: { name: 'GSI3PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI3SK', type: dynamodb.AttributeType.STRING },
    });

    // 5. SNS Topic for mobile push fanout
    const pushTopic = new sns.Topic(this, 'PushTopic', {
      topicName: `${prefix}-push`,
      masterKey,
    });

    // Lambda code asset
    const apiDistPath = props.lambdaAssetPath ?? path.resolve(__dirname, '../../../services/api/dist');
    const codeAsset = props.useInlineCodeForTest
      ? lambda.Code.fromInline('export const handler = async () => ({ statusCode: 200, body: "ok" });')
      : lambda.Code.fromAsset(apiDistPath);

    // 6. Cognito Custom Auth OTP Triggers + User Pool + Groups
    const defineOtpFn = new lambda.Function(this, 'DefineOtpChallengeFn', {
      functionName: `${prefix}-define-otp`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handlers/cognito-otp-triggers.defineAuthChallenge',
      code: codeAsset,
      timeout: cdk.Duration.seconds(5),
      tracing: lambda.Tracing.ACTIVE,
    });

    const createOtpFn = new lambda.Function(this, 'CreateOtpChallengeFn', {
      functionName: `${prefix}-create-otp`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handlers/cognito-otp-triggers.createAuthChallenge',
      code: codeAsset,
      timeout: cdk.Duration.seconds(5),
      tracing: lambda.Tracing.ACTIVE,
      environment: { ENABLE_SMS: config.stage === 'prod' ? 'true' : 'false' },
    });
    createOtpFn.addToRolePolicy(
      new iam.PolicyStatement({ actions: ['sns:Publish'], resources: ['*'] })
    );

    const verifyOtpFn = new lambda.Function(this, 'VerifyOtpChallengeFn', {
      functionName: `${prefix}-verify-otp`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handlers/cognito-otp-triggers.verifyAuthChallengeResponse',
      code: codeAsset,
      timeout: cdk.Duration.seconds(5),
      tracing: lambda.Tracing.ACTIVE,
    });

    const userPool = new cognito.UserPool(this, 'UserPool', {
      userPoolName: `${prefix}-users`,
      selfSignUpEnabled: true,
      signInAliases: { email: true, phone: true },
      autoVerify: { email: true, phone: true },
      standardAttributes: {
        email: { required: false, mutable: true },
        phoneNumber: { required: false, mutable: true },
        fullname: { required: true, mutable: true },
      },
      customAttributes: {
        country_code: new cognito.StringAttribute({ mutable: true }),
      },
      lambdaTriggers: {
        defineAuthChallenge: defineOtpFn,
        createAuthChallenge: createOtpFn,
        verifyAuthChallengeResponse: verifyOtpFn,
      },
      removalPolicy,
    });

    // Google OIDC Identity Provider (client ID/secret configured in AWS Secrets Manager / Console)
    const googleIdp = new cognito.UserPoolIdentityProviderGoogle(this, 'GoogleIdp', {
      userPool,
      clientId: process.env.GOOGLE_OAUTH_CLIENT_ID ?? 'REPLACE_WITH_GOOGLE_OAUTH_CLIENT_ID',
      clientSecretValue: cdk.SecretValue.secretsManager(googleMapsSecret.secretName, {
        jsonField: 'oauthClientSecret',
      }),
      scopes: ['openid', 'email', 'profile'],
      attributeMapping: {
        email: cognito.ProviderAttribute.GOOGLE_EMAIL,
        fullname: cognito.ProviderAttribute.GOOGLE_NAME,
        profilePicture: cognito.ProviderAttribute.GOOGLE_PICTURE,
      },
    });

    const userPoolClient = userPool.addClient('WebAndMobileClient', {
      userPoolClientName: `${prefix}-app-client`,
      generateSecret: false,
      authFlows: { custom: true, userSrp: true },
      supportedIdentityProviders: [
        cognito.UserPoolClientIdentityProvider.GOOGLE,
        cognito.UserPoolClientIdentityProvider.COGNITO,
      ],
      oAuth: {
        flows: { authorizationCodeGrant: true },
        scopes: [cognito.OAuthScope.OPENID, cognito.OAuthScope.EMAIL, cognito.OAuthScope.PROFILE],
        callbackUrls: config.callbackUrls,
        logoutUrls: config.logoutUrls,
      },
    });
    userPoolClient.node.addDependency(googleIdp);

    userPool.addDomain('CognitoDomain', {
      cognitoDomain: { domainPrefix: `${prefix}-auth-${this.account}` },
    });

    for (const groupName of ['client', 'family', 'volunteer', 'admin']) {
      new cognito.CfnUserPoolGroup(this, `Group-${groupName}`, {
        userPoolId: userPool.userPoolId,
        groupName,
        description: `Apno Saath ${groupName} role group`,
      });
    }

    // 7. WebSocket API for sub-2s broadcast & live tracking
    const wsHandlerFn = new lambda.Function(this, 'WsHandlerFn', {
      functionName: `${prefix}-ws`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handlers/ws-handler.handler',
      code: codeAsset,
      memorySize: 512,
      timeout: cdk.Duration.seconds(10),
      tracing: lambda.Tracing.ACTIVE,
      environment: {
        TABLE_NAME: mainTable.tableName,
        DEFAULT_COUNTRY: config.countryCode,
      },
    });
    mainTable.grantReadWriteData(wsHandlerFn);

    const wsApi = new apigwv2.WebSocketApi(this, 'WebSocketApi', {
      apiName: `${prefix}-ws`,
      connectRouteOptions: { integration: new WebSocketLambdaIntegration('ConnectInt', wsHandlerFn) },
      disconnectRouteOptions: { integration: new WebSocketLambdaIntegration('DisconnectInt', wsHandlerFn) },
      defaultRouteOptions: { integration: new WebSocketLambdaIntegration('DefaultInt', wsHandlerFn) },
    });

    const wsStage = new apigwv2.WebSocketStage(this, 'WebSocketStage', {
      webSocketApi: wsApi,
      stageName: config.stage,
      autoDeploy: true,
    });

    const wsManagementEndpoint = `https://${wsApi.apiId}.execute-api.${this.region}.amazonaws.com/${config.stage}`;
    wsApi.grantManageConnections(wsHandlerFn);

    // 8. Step Functions Dispatch Escalation State Machine (3km -> 5km -> 8km -> Escalate)
    const dispatchTaskFn = new lambda.Function(this, 'DispatchTaskFn', {
      functionName: `${prefix}-dispatch-task`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handlers/step-functions-dispatch.handler',
      code: codeAsset,
      memorySize: 512,
      timeout: cdk.Duration.seconds(15),
      tracing: lambda.Tracing.ACTIVE,
      environment: {
        TABLE_NAME: mainTable.tableName,
        PUSH_TOPIC_ARN: pushTopic.topicArn,
        WS_MANAGEMENT_ENDPOINT: wsManagementEndpoint,
        GOOGLE_MAPS_SECRET_ARN: googleMapsSecret.secretArn,
      },
    });
    mainTable.grantReadWriteData(dispatchTaskFn);
    pushTopic.grantPublish(dispatchTaskFn);
    googleMapsSecret.grantRead(dispatchTaskFn);
    wsApi.grantManageConnections(dispatchTaskFn);

    const waitWave = new sfn.Wait(this, 'WaitForVolunteerAccept', {
      time: sfn.WaitTime.secondsPath('$.waveTimeoutSeconds'),
    });

    const checkStatusTask = new tasks.LambdaInvoke(this, 'CheckBookingStatus', {
      lambdaFunction: dispatchTaskFn,
      payload: sfn.TaskInput.fromObject({
        action: 'CHECK_STATUS',
        'bookingId.$': '$.bookingId',
        'waveIndex.$': '$.waveIndex',
      }),
      outputPath: '$.Payload',
    });

    const dispatchNextWaveTask = new tasks.LambdaInvoke(this, 'DispatchNextRadiusWave', {
      lambdaFunction: dispatchTaskFn,
      payload: sfn.TaskInput.fromObject({
        action: 'DISPATCH_WAVE',
        'bookingId.$': '$.bookingId',
        'waveIndex.$': '$.waveIndex',
      }),
      outputPath: '$.Payload',
    });

    const escalateTask = new tasks.LambdaInvoke(this, 'EscalateUnacceptedBooking', {
      lambdaFunction: dispatchTaskFn,
      payload: sfn.TaskInput.fromObject({
        action: 'ESCALATE',
        'bookingId.$': '$.bookingId',
        'waveIndex.$': '$.waveIndex',
      }),
      outputPath: '$.Payload',
    });

    const acceptedDone = new sfn.Succeed(this, 'VolunteerAssigned');
    const escalatedDone = new sfn.Succeed(this, 'EscalatedToSupport');

    const definition = waitWave
      .next(checkStatusTask)
      .next(
        new sfn.Choice(this, 'IsStillSearching?')
          .when(
            sfn.Condition.and(
              sfn.Condition.booleanEquals('$.shouldContinue', true),
              sfn.Condition.booleanEquals('$.hasMoreWaves', true)
            ),
            dispatchNextWaveTask.next(waitWave)
          )
          .when(
            sfn.Condition.and(
              sfn.Condition.booleanEquals('$.shouldContinue', true),
              sfn.Condition.booleanEquals('$.hasMoreWaves', false)
            ),
            escalateTask.next(escalatedDone)
          )
          .otherwise(acceptedDone)
      );

    const dispatchStateMachine = new sfn.StateMachine(this, 'DispatchStateMachine', {
      stateMachineName: `${prefix}-dispatch-sfn`,
      definitionBody: sfn.DefinitionBody.fromChainable(definition),
      tracingEnabled: true,
      timeout: cdk.Duration.minutes(15),
    });

    // 9. REST API Lambda & API Gateway (with Cognito Authorizer + CloudWatch Alarms)
    const restApiFn = new lambda.Function(this, 'RestApiFn', {
      functionName: `${prefix}-rest-api`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handlers/rest-router.handler',
      code: codeAsset,
      memorySize: 1024,
      timeout: cdk.Duration.seconds(15),
      tracing: lambda.Tracing.ACTIVE,
      environment: {
        TABLE_NAME: mainTable.tableName,
        DOCUMENTS_BUCKET_NAME: documentsBucket.bucketName,
        PUSH_TOPIC_ARN: pushTopic.topicArn,
        WS_MANAGEMENT_ENDPOINT: wsManagementEndpoint,
        DISPATCH_STATE_MACHINE_ARN: dispatchStateMachine.stateMachineArn,
        GOOGLE_MAPS_SECRET_ARN: googleMapsSecret.secretArn,
        RAZORPAY_SECRET_ARN: razorpaySecret.secretArn,
        STRIPE_SECRET_ARN: stripeSecret.secretArn,
        VOICE_PROXY_SECRET_ARN: voiceProxySecret.secretArn,
        DEFAULT_COUNTRY: config.countryCode,
      },
    });
    mainTable.grantReadWriteData(restApiFn);
    documentsBucket.grantReadWrite(restApiFn);
    pushTopic.grantPublish(restApiFn);
    dispatchStateMachine.grantStartExecution(restApiFn);
    googleMapsSecret.grantRead(restApiFn);
    razorpaySecret.grantRead(restApiFn);
    stripeSecret.grantRead(restApiFn);
    voiceProxySecret.grantRead(restApiFn);
    wsApi.grantManageConnections(restApiFn);

    const restApi = new apigateway.LambdaRestApi(this, 'RestApi', {
      restApiName: `${prefix}-rest`,
      handler: restApiFn,
      proxy: true,
      deployOptions: {
        stageName: config.stage,
        tracingEnabled: true,
        metricsEnabled: true,
        throttlingRateLimit: 500,
        throttlingBurstLimit: 1000,
      },
    });

    // 10. EventBridge Scheduled Dispatch & Reminders (every 5 minutes)
    const schedulerFn = new lambda.Function(this, 'SchedulerFn', {
      functionName: `${prefix}-scheduler`,
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handlers/eventbridge-jobs.handler',
      code: codeAsset,
      timeout: cdk.Duration.seconds(30),
      tracing: lambda.Tracing.ACTIVE,
      environment: {
        TABLE_NAME: mainTable.tableName,
        DISPATCH_STATE_MACHINE_ARN: dispatchStateMachine.stateMachineArn,
        PUSH_TOPIC_ARN: pushTopic.topicArn,
        WS_MANAGEMENT_ENDPOINT: wsManagementEndpoint,
      },
    });
    mainTable.grantReadWriteData(schedulerFn);
    dispatchStateMachine.grantStartExecution(schedulerFn);
    pushTopic.grantPublish(schedulerFn);
    wsApi.grantManageConnections(schedulerFn);

    new events.Rule(this, 'ScheduledBookingRule', {
      ruleName: `${prefix}-scheduled-dispatch`,
      schedule: events.Schedule.rate(cdk.Duration.minutes(5)),
      targets: [new targets.LambdaFunction(schedulerFn)],
    });

    // 11. AWS WAFv2 Regional WebACL protecting API Gateway
    const webAcl = new wafv2.CfnWebACL(this, 'ApiWafAcl', {
      name: `${prefix}-waf`,
      scope: 'REGIONAL',
      defaultAction: { allow: {} },
      visibilityConfig: {
        cloudWatchMetricsEnabled: true,
        metricName: `${prefix}-waf`,
        sampledRequestsEnabled: true,
      },
      rules: [
        {
          name: 'RateLimitRule',
          priority: 1,
          action: { block: {} },
          statement: {
            rateBasedStatement: {
              limit: config.wafRateLimitPer5Min,
              aggregateKeyType: 'IP',
            },
          },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: `${prefix}-rate-limit`,
            sampledRequestsEnabled: true,
          },
        },
        {
          name: 'AWSManagedRulesCommonRuleSet',
          priority: 2,
          overrideAction: { none: {} },
          statement: {
            managedRuleGroupStatement: {
              vendorName: 'AWS',
              name: 'AWSManagedRulesCommonRuleSet',
            },
          },
          visibilityConfig: {
            cloudWatchMetricsEnabled: true,
            metricName: `${prefix}-common-rules`,
            sampledRequestsEnabled: true,
          },
        },
      ],
    });

    new wafv2.CfnWebACLAssociation(this, 'ApiWafAssoc', {
      resourceArn: `arn:aws:apigateway:${this.region}::/restapis/${restApi.restApiId}/stages/${config.stage}`,
      webAclArn: webAcl.attrArn,
    });

    // 12. CloudWatch Observability Dashboard & Alarms
    const api5xxAlarm = new cloudwatch.Alarm(this, 'Api5xxAlarm', {
      alarmName: `${prefix}-api-5xx`,
      metric: restApi.metricServerError({ period: cdk.Duration.minutes(5) }),
      threshold: 5,
      evaluationPeriods: 1,
      alarmDescription: 'High 5xx rate on Apno Saath REST API',
    });

    const dispatchFailedAlarm = new cloudwatch.Alarm(this, 'DispatchFailedAlarm', {
      alarmName: `${prefix}-dispatch-sfn-failed`,
      metric: dispatchStateMachine.metricFailed({ period: cdk.Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: 'Step Functions dispatch execution failed',
    });

    const dashboard = new cloudwatch.Dashboard(this, 'OpsDashboard', {
      dashboardName: `${prefix}-ops`,
    });
    dashboard.addWidgets(
      new cloudwatch.GraphWidget({
        title: 'REST API Latency (p95) & Requests',
        left: [restApi.metricLatency({ statistic: 'p95' })],
        right: [restApi.metricCount()],
      }),
      new cloudwatch.AlarmWidget({ title: 'API 5XX Alarm', alarm: api5xxAlarm }),
      new cloudwatch.AlarmWidget({ title: 'Dispatch Failures', alarm: dispatchFailedAlarm })
    );

    this.restApiUrl = new cdk.CfnOutput(this, 'RestApiUrl', { value: restApi.url });
    this.wsApiUrl = new cdk.CfnOutput(this, 'WsApiUrl', { value: wsStage.url });
    this.userPoolId = new cdk.CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
  }
}
