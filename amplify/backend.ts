import { defineBackend } from '@aws-amplify/backend';
import { Duration, Stack } from 'aws-cdk-lib';
import {
  AuthorizationType,
  CognitoUserPoolsAuthorizer,
  Cors,
  LambdaIntegration,
  ResponseType,
  RestApi,
} from 'aws-cdk-lib/aws-apigateway';
import {
  Alarm,
  AlarmStatusWidget,
  ComparisonOperator,
  Dashboard,
  GraphWidget,
  Metric,
  TextWidget,
  TreatMissingData,
} from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import { Effect, Policy, PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { Topic } from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import { auth } from './auth/resource';
import { postConfirmation } from './auth/post-confirmation/resource';
import { data } from './data/resource';
import { storage } from './storage/resource';
import { photoApi } from './functions/photo-api/resource';

const backend = defineBackend({
  auth,
  postConfirmation,
  data,
  storage,
  photoApi,
});

/* ------------------------------------------------------------------ */
/* S3 access for the "Users" group                                     */
/* ------------------------------------------------------------------ */
// Members of a Cognito group assume that group's IAM role (not the default
// authenticated role), so the Users group needs its own storage permissions.
// Each user may write/delete only in photos/<their identity id>/ and read all photos.
const bucket = backend.storage.resources.bucket;
const usersGroupRole = backend.auth.resources.groups['Users'].role;
new Policy(Stack.of(bucket), 'UsersGroupPhotoAccess', {
  roles: [usersGroupRole],
  statements: [
    new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['s3:PutObject', 's3:DeleteObject'],
      resources: [bucket.bucketArn + '/photos/${cognito-identity.amazonaws.com:sub}/*'],
    }),
    new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['s3:GetObject'],
      resources: [bucket.bucketArn + '/photos/*'],
    }),
    new PolicyStatement({
      effect: Effect.ALLOW,
      actions: ['s3:ListBucket'],
      resources: [bucket.bucketArn],
      conditions: { StringLike: { 's3:prefix': ['photos/', 'photos/*'] } },
    }),
  ],
});
/* ------------------------------------------------------------------ */
/* REST API: API Gateway + Lambda, protected by Cognito User Pool      */
/* ------------------------------------------------------------------ */
const apiStack = backend.createStack('rest-api-stack');

const restApi = new RestApi(apiStack, 'PhotoRestApi', {
  restApiName: 'photovaultRestApi',
  deploy: true,
  deployOptions: {
    stageName: 'prod',
    metricsEnabled: true,
  },
  defaultCorsPreflightOptions: {
    allowOrigins: Cors.ALL_ORIGINS,
    allowMethods: Cors.ALL_METHODS,
    allowHeaders: Cors.DEFAULT_HEADERS,
  },
});

// Make 401/403 responses from the authorizer readable by the browser (CORS).
restApi.addGatewayResponse('Default4xx', {
  type: ResponseType.DEFAULT_4XX,
  responseHeaders: {
    'Access-Control-Allow-Origin': "'*'",
    'Access-Control-Allow-Headers': "'*'",
  },
});

const lambdaIntegration = new LambdaIntegration(backend.photoApi.resources.lambda);

const cognitoAuthorizer = new CognitoUserPoolsAuthorizer(apiStack, 'CognitoAuthorizer', {
  cognitoUserPools: [backend.auth.resources.userPool],
});

const protectedMethod = {
  authorizationType: AuthorizationType.COGNITO,
  authorizer: cognitoAuthorizer,
};

// Public
restApi.root.addResource('health').addMethod('GET', lambdaIntegration);
// Protected by Cognito
restApi.root.addResource('profile').addMethod('GET', lambdaIntegration, protectedMethod);
restApi.root
  .addResource('admin')
  .addResource('test-error')
  .addMethod('GET', lambdaIntegration, protectedMethod);

backend.addOutput({
  custom: {
    API: {
      [restApi.restApiName]: {
        endpoint: restApi.url,
        region: Stack.of(restApi).region,
        apiName: restApi.restApiName,
      },
    },
  },
});

/* ------------------------------------------------------------------ */
/* Monitoring: CloudWatch dashboard + alarm (+ optional email via SNS)  */
/* ------------------------------------------------------------------ */
const monitoringStack = backend.createStack('monitoring-stack');
const apiFn = backend.photoApi.resources.lambda;
const triggerFn = backend.postConfirmation.resources.lambda;
const graphqlApiId = backend.data.resources.graphqlApi.apiId;
const period = Duration.minutes(5);

const appSyncMetric = (metricName: string, statistic = 'Sum') =>
  new Metric({
    namespace: 'AWS/AppSync',
    metricName,
    dimensionsMap: { GraphQLAPIId: graphqlApiId },
    statistic,
    period,
  });

const dashboard = new Dashboard(monitoringStack, 'PhotoVaultDashboard', {
  defaultInterval: Duration.hours(3),
});

dashboard.addWidgets(
  new TextWidget({
    markdown: '# PhotoVault monitoring\nREST API, Lambda functions and AppSync GraphQL API',
    width: 24,
    height: 2,
  }),
);
dashboard.addWidgets(
  new GraphWidget({
    title: 'REST API Lambda: invocations & errors',
    left: [apiFn.metricInvocations({ period }), apiFn.metricErrors({ period })],
    width: 12,
  }),
  new GraphWidget({
    title: 'REST API Lambda: duration (avg)',
    left: [apiFn.metricDuration({ period })],
    width: 12,
  }),
);
dashboard.addWidgets(
  new GraphWidget({
    title: 'API Gateway: requests, 4XX, 5XX',
    left: [
      restApi.metricCount({ period }),
      restApi.metricClientError({ period }),
      restApi.metricServerError({ period }),
    ],
    width: 12,
  }),
  new GraphWidget({
    title: 'API Gateway: latency (avg)',
    left: [restApi.metricLatency({ period })],
    width: 12,
  }),
);
dashboard.addWidgets(
  new GraphWidget({
    title: 'AppSync GraphQL: requests & errors',
    left: [
      appSyncMetric('Latency', 'SampleCount'),
      appSyncMetric('4XXError'),
      appSyncMetric('5XXError'),
    ],
    width: 12,
  }),
  new GraphWidget({
    title: 'Post Confirmation trigger: invocations & errors',
    left: [triggerFn.metricInvocations({ period }), triggerFn.metricErrors({ period })],
    width: 12,
  }),
);

const alarmTopic = new Topic(monitoringStack, 'PhotoVaultAlarmTopic', {
  displayName: 'PhotoVault alarms',
});

// Set ALARM_EMAIL in Amplify Hosting > Environment variables to get an email when the alarm fires.
const alarmEmail = process.env.ALARM_EMAIL;
if (alarmEmail) {
  alarmTopic.addSubscription(new EmailSubscription(alarmEmail));
}

const lambdaErrorAlarm = new Alarm(monitoringStack, 'PhotoApiErrorAlarm', {
  alarmDescription: 'photo-api Lambda reported 1 or more errors in 5 minutes',
  metric: apiFn.metricErrors({ period }),
  threshold: 1,
  evaluationPeriods: 1,
  comparisonOperator: ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
  treatMissingData: TreatMissingData.NOT_BREACHING,
});
lambdaErrorAlarm.addAlarmAction(new SnsAction(alarmTopic));
lambdaErrorAlarm.addOkAction(new SnsAction(alarmTopic));

dashboard.addWidgets(
  new AlarmStatusWidget({
    title: 'Alarm status',
    alarms: [lambdaErrorAlarm],
    width: 24,
  }),
);
