import { type ClientSchema, a, defineData } from '@aws-amplify/backend';

/**
 * GraphQL API (AWS AppSync + DynamoDB).
 * Every operation requires a Cognito User Pool token:
 *  - owners can create/read/update/delete their own photos
 *  - any signed-in user can read all photos (shared gallery)
 *  - Admins group can manage every photo
 */
const schema = a.schema({
  Photo: a
    .model({
      title: a.string().required(),
      description: a.string(),
      imageKey: a.string().required(),
      uploaderEmail: a.string(),
      // Owners cannot hand a record over to someone else.
            // Everyone signed in can read the owner; nobody can reassign a photo to someone else.
      owner: a
        .string()
        .authorization((allow) => [
          allow.owner().to(['read', 'delete']),
          allow.authenticated().to(['read']),
          allow.group('Admins').to(['read', 'delete']),
        ]),
    .authorization((allow) => [
      allow.owner(),
      allow.authenticated().to(['read']),
      allow.group('Admins'),
    ]),
});

export type Schema = ClientSchema<typeof schema>;

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
});
