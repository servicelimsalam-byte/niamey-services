import { getErrorMessage } from '../errors';

describe('getErrorMessage', () => {
  test('maps known error codes to French messages', () => {
    expect(getErrorMessage(new Error('ADMIN_REQUIRED'))).toBe('Droits administrateur requis.');
    expect(getErrorMessage('AUTH_REQUIRED')).toBe('Vous devez être connecté.');
  });

  test('returns raw message for unknown errors', () => {
    expect(getErrorMessage(new Error('RESEAU_COUPE'))).toBe('RESEAU_COUPE');
  });

  test('returns fallback for empty errors', () => {
    expect(getErrorMessage(null)).toBe('Une erreur est survenue.');
    expect(getErrorMessage(undefined, 'Fallback')).toBe('Fallback');
  });
});
