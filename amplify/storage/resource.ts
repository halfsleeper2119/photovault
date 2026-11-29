import { defineStorage } from '@aws-amplify/backend';

/**
 * Amazon S3 bucket for pictures.
 * photos/{entity_id}/* -> each user writes to their own folder (Cognito identity ID),
 * every signed-in user can view, Admins can delete anything.
 */
export const storage = defineStorage({
  name: 'photovaultImages',
  access: (allow) => ({
    'photos/{entity_id}/*': [
      allow.entity('identity').to(['read', 'write', 'delete']),
      allow.authenticated.to(['read']),
      allow.groups(['Admins']).to(['read', 'write', 'delete']),
    ],
  }),
});
