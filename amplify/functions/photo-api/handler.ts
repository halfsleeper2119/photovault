import type { APIGatewayProxyHandler, APIGatewayProxyResult } from 'aws-lambda';

const json = (statusCode: number, body: unknown): APIGatewayProxyResult => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
  },
  body: JSON.stringify(body),
});

const parseGroups = (raw: unknown): string[] => {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string' && raw.length > 0) {
    // API Gateway passes the groups claim as "[Admins Users]" or "Admins,Users"
    return raw
      .replace(/^\[|\]$/g, '')
      .split(/[,\s]+/)
      .filter(Boolean);
  }
  return [];
};

/**
 * REST API (API Gateway + Lambda).
 *  GET /health  -> public health check
 *  GET /profile -> protected by Cognito; returns caller identity and groups
 *  GET /admin/test-error -> protected; Admins only; throws on purpose to demo CloudWatch alarm
 */
export const handler: APIGatewayProxyHandler = async (event) => {
  const route = `${event.httpMethod} ${event.resource}`;
  const claims = (event.requestContext.authorizer?.claims ?? {}) as Record<string, unknown>;
  const groups = parseGroups(claims['cognito:groups']);

  console.log(JSON.stringify({ message: 'request', route, user: claims.email ?? 'anonymous' }));

  switch (route) {
    case 'GET /health':
      return json(200, { status: 'ok', time: new Date().toISOString() });

    case 'GET /profile':
      return json(200, {
        message: 'Authenticated request via API Gateway + Lambda',
        email: claims.email,
        sub: claims.sub,
        groups,
        isAdmin: groups.includes('Admins'),
        requestId: event.requestContext.requestId,
        time: new Date().toISOString(),
      });

    case 'GET /admin/test-error':
      if (!groups.includes('Admins')) {
        return json(403, { message: 'Admins only' });
      }
      // Intentional failure: shows up as a Lambda error metric and trips the CloudWatch alarm.
      throw new Error(
        'Intentional test error triggered by an admin for CloudWatch monitoring demo',
      );

    default:
      return json(404, { message: `No route for ${route}` });
  }
};
