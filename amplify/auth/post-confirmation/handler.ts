import type { PostConfirmationTriggerHandler } from 'aws-lambda';
import {
  CognitoIdentityProviderClient,
  AdminAddUserToGroupCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { env } from '$amplify/env/post-confirmation';

const client = new CognitoIdentityProviderClient();

/**
 * Runs once after a user signs up (email) or signs in with Google for the first time.
 * Places every new user into the default "Users" group.
 */
export const handler: PostConfirmationTriggerHandler = async (event) => {
  await client.send(
    new AdminAddUserToGroupCommand({
      GroupName: env.GROUP_NAME,
      Username: event.userName,
      UserPoolId: event.userPoolId,
    }),
  );

  console.log(
    JSON.stringify({
      message: 'User added to default group',
      group: env.GROUP_NAME,
      username: event.userName,
      triggerSource: event.triggerSource,
    }),
  );

  return event;
};
