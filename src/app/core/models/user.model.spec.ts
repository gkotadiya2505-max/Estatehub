import { getAuthErrorMessage } from './user.model';

describe('getAuthErrorMessage', () => {
  it('includes backend field validation details with the API message', () => {
    const message = getAuthErrorMessage(
      {
        error: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Please check the provided information.',
          },
          fields: {
            email: 'Enter a valid email address.',
            password: 'Password is too short.',
          },
        },
      },
      'Request failed.',
    );

    expect(message).toBe(
      'Please check the provided information. email: Enter a valid email address. password: Password is too short.',
    );
  });
});
