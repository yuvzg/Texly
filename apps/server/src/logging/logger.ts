import pino from 'pino';

export const logger = pino({
  level: process.env['LOG_LEVEL'] ?? 'info',
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'headers.authorization',
      'headers.cookie',
      'password',
      'token',
      'accessToken',
      'refreshToken',
      'url',
      'presignedUrl',
      'uploadUrl',
      'downloadUrl',
      'x-amz-signature',
      'X-Amz-Signature',
      'X-Amz-Security-Token',
      'prompt',
      'content',
    ],
    censor: '[REDACTED]',
  },
});

export function createChildLogger(moduleName: string) {
  return logger.child({ module: moduleName });
}
