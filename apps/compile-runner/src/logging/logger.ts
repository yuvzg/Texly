import pino from 'pino';

export function redactPresignedUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl);
    return `${parsed.origin}${parsed.pathname}?[REDACTED]`;
  } catch {
    return '[REDACTED_URL]';
  }
}

export const logger = pino({
  level: process.env['LOG_LEVEL'] ?? 'info',
  base: { service: 'compile-runner' },
  redact: {
    paths: [
      'url',
      'presignedUrl',
      'inputs.textBundle.url',
      'inputs.assets[*].url',
      'outputs.pdf.url',
      'outputs.synctex.url',
      'outputs.log.url',
      'headers.authorization',
      'headers.cookie',
      'token',
      'x-amz-signature',
      'X-Amz-Signature',
      'X-Amz-Credential',
      'X-Amz-Security-Token',
    ],
    censor: '[REDACTED]',
  },
});
