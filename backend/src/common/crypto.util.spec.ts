import {
  decryptCitizenId,
  encryptCitizenId,
  maskCitizenId,
  validateThaiCitizenId,
} from './crypto.util';

function validCitizenId(): string {
  for (let base = 1000000000000; base <= 9999999999999; base++) {
    const digits = String(base).padStart(13, '0');
    if (validateThaiCitizenId(digits)) return digits;
  }
  throw new Error('No valid citizen ID found');
}

describe('citizen ID utilities', () => {
  beforeEach(() => {
    process.env.AES_CITIZEN_ID_KEY = 'unit-test-citizen-key';
  });

  it('encrypts and decrypts the same citizen ID', () => {
    const citizenId = validCitizenId();
    const encrypted = encryptCitizenId(citizenId);

    expect(encrypted).not.toContain(citizenId);
    expect(decryptCitizenId(encrypted)).toBe(citizenId);
  });

  it('rejects malformed encrypted values', () => {
    expect(() => decryptCitizenId('invalid')).toThrow(
      'Invalid encrypted format for citizen ID',
    );
  });

  it('masks a 13-digit citizen ID', () => {
    const citizenId = validCitizenId();
    expect(maskCitizenId(citizenId)).toBe(
      `${citizenId[0]}-${citizenId.slice(1, 5)}-XXXXX-XX-${citizenId[12]}`,
    );
  });

  it('rejects identical digits and malformed checksum', () => {
    expect(validateThaiCitizenId('1111111111111')).toBe(false);
    expect(validateThaiCitizenId('123')).toBe(false);
  });

  it('accepts a 13-digit citizen ID with a valid checksum', () => {
    expect(validateThaiCitizenId(validCitizenId())).toBe(true);
  });
});
