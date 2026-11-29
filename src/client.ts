import { generateClient } from 'aws-amplify/data';
import type { Schema } from '../amplify/data/resource';

/** Typed GraphQL (AppSync) client. Uses the Cognito User Pool token by default. */
export const client = generateClient<Schema>();

export type Photo = Schema['Photo']['type'];
