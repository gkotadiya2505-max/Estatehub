import type { Response } from 'express';

export interface FieldValidationIssue {
  path: readonly PropertyKey[];
  message: string;
}

export function sendValidationError(
  response: Response,
  issues: readonly FieldValidationIssue[],
  message = 'Please check the provided information.',
): void {
  const fields: Record<string, string> = {};
  for (const issue of issues) {
    const field = issue.path.map(String).join('.');
    if (field && !fields[field]) fields[field] = issue.message;
  }
  response.status(400).json({
    error: { code: 'VALIDATION_ERROR', message },
    fields,
  });
}
