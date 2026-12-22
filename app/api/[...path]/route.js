import { handleApiRequest } from '@/server/http/handler';

// Every /api/* request goes through one handler with its own route table
// (see server/routes.js). Node runtime: Mongoose and bcrypt don't run on the edge.
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = handleApiRequest;
export const POST = handleApiRequest;
export const PUT = handleApiRequest;
export const PATCH = handleApiRequest;
export const DELETE = handleApiRequest;
