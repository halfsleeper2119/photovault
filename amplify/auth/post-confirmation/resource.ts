import { defineFunction } from '@aws-amplify/backend';

export const postConfirmation = defineFunction({
  name: 'post-confirmation',
  environment: {
    GROUP_NAME: 'Users',
  },
  // Deploy alongside auth to avoid a circular dependency between stacks.
  resourceGroupName: 'auth',
  logging: {
    format: 'json',
    level: 'info',
    retention: '1 week',
  },
});
