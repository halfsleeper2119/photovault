import { defineAuth, secret } from '@aws-amplify/backend';
import { postConfirmation } from './post-confirmation/resource';

/**
 * Callback/logout URLs for the Cognito Hosted UI (used by Google sign-in).
 * During an Amplify Hosting build, AWS_APP_ID and AWS_BRANCH are set automatically,
 * so the live URL is added without editing this file. Localhost is always allowed for dev.
 */
const appId = process.env.AWS_APP_ID;
const branch = process.env.AWS_BRANCH;
const hostedUrl = appId && branch ? `https://${branch}.${appId}.amplifyapp.com/` : undefined;
const redirectUrls = ['http://localhost:5173/', ...(hostedUrl ? [hostedUrl] : [])];

export const auth = defineAuth({
  loginWith: {
    email: true,
    externalProviders: {
      google: {
        clientId: secret('GOOGLE_CLIENT_ID'),
        clientSecret: secret('GOOGLE_CLIENT_SECRET'),
        scopes: ['email', 'profile', 'openid'],
        attributeMapping: {
          email: 'email',
        },
      },
      scopes: ['EMAIL', 'OPENID', 'PROFILE'],
      callbackUrls: redirectUrls,
      logoutUrls: redirectUrls,
    },
  },
  groups: ['Admins', 'Users'],
  triggers: {
    postConfirmation,
  },
  access: (allow) => [allow.resource(postConfirmation).to(['addUserToGroup'])],
});
