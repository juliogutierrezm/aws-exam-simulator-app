import { environment } from '../../../environments/environment';

const sensitivePatterns = [
  /Bearer\s+[A-Za-z0-9._~+/-]+=*/gi,
  /[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
];

export function authDiagnostic(event: string, details?: Record<string, unknown>): void {
  if (environment.production || environment.deploymentEnvironment !== 'dev') return;
  console.info('[CloudCase Auth]', event, details ?? '');
}

export function authErrorDiagnostic(event: string, error: unknown, username?: string): void {
  if (environment.production || environment.deploymentEnvironment !== 'dev') return;

  const details = sanitizedAuthError(error, username);
  console.error('[CloudCase Auth]', event, details);
}

export function sanitizedAuthError(error: unknown, username?: string): { name: string; message: string } {
  const candidate = error instanceof Error ? error : new Error(String(error));
  let message = candidate.message;
  for (const pattern of sensitivePatterns) message = message.replace(pattern, '[redacted]');
  if (username) message = message.replaceAll(username, '[redacted]');

  return {
    name: candidate.name,
    message: message.slice(0, 240),
  };
}
