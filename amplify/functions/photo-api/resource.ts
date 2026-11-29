import { defineFunction } from '@aws-amplify/backend';

export const photoApi = defineFunction({
  name: 'photo-api',
  timeoutSeconds: 10,
  logging: {
    format: 'json',
    level: 'info',
    retention: '1 week',
  },
});
