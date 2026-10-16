import { handle } from "../server/app";

// vercel.json rewrites /api/* here, passing the sub-path as ?__path.
export const GET = handle, POST = handle, PUT = handle;
