import mongoose from 'mongoose';

/** Error with an HTTP status. Throw it from controllers/services. */
export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Map any thrown error to [status, body]. Unknown errors are logged and hidden. */
export function errorToResponse(err) {
  if (err instanceof HttpError) return [err.status, { error: err.message, details: err.details }];
  if (err instanceof mongoose.Error.CastError) return [404, { error: 'Not found' }];
  if (err instanceof mongoose.Error.ValidationError) {
    return [400, { error: 'Validation failed', details: err.errors }];
  }
  if (err?.code === 11000) return [409, { error: 'Already exists', details: err.keyValue }];
  console.error(err);
  return [500, { error: 'Something went wrong' }];
}
