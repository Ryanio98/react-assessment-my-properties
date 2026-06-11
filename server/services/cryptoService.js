const crypto = require('crypto');

/**
 * Crypto Service
 * Handles AES-256-GCM encryption/decryption of sensitive data
 * Uses PBKDF2 key derivation for better security
 */

const ALGORITHM = 'aes-256-gcm';
const SALT = 'auth_validator_salt'; // Fixed salt for deterministic encryption
const ITERATIONS = 100000;
const DIGEST = 'sha256';
const VALIDATOR_DECRYPTION_KEY = 'secure-validator-encryption-key';

/**
 * Derives encryption key from secret using PBKDF2
 * @param {string} secret - The secret key (e.g., JWT_SECRET)
 * @returns {Buffer} 32-byte derived key
 */
function deriveKey(secret) {
  return crypto.pbkdf2Sync(secret, SALT, ITERATIONS, 32, DIGEST);
}

/**
 * Encrypts data using AES-256-GCM
 * @param {string} plaintext - Data to encrypt
 * @param {string} secret - Secret key for derivation
 * @returns {string} Encrypted data in format: iv:authTag:encryptedData (hex encoded)
 */
function encrypt(plaintext, secret) {
  try {
    const key = deriveKey(secret);
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
    
    const encrypted = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    
    const authTag = cipher.getAuthTag();
    
    // Return iv:authTag:encryptedData (all hex encoded for safe storage)
    return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
  } catch (error) {
    console.error('Encryption failed:', error.message);
    return null;
  }
}

/**
 * Decrypts data encrypted with encrypt()
 * @param {string} encryptedData - Encrypted data in format: iv:authTag:encryptedData
 * @param {string} secret - Secret key for derivation
 * @returns {string|null} Decrypted plaintext or null if decryption fails
 */
function decrypt(encryptedData, secret) {
  try {
    const key = deriveKey(secret);
    const [ivHex, authTagHex, cipherHex] = encryptedData.split(':');
    
    if (!ivHex || !authTagHex || !cipherHex) {
      throw new Error('Invalid encrypted data format');
    }
    
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(authTagHex, 'hex');
    const ciphertext = Buffer.from(cipherHex, 'hex');
    
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(authTag);
    
    const decryptedUrl = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    
    return decryptedUrl.toString('utf8');
  } catch (error) {
    console.error('Decryption failed:', error.message);
    return null;
  }
}

/**
 * Decrypts validator URL using fixed encryption key
 * @param {string} encryptedUrl - Encrypted URL from JWT_SECRET
 * @returns {string|null} Decrypted URL or null if decryption fails
 */
function decryptValidatorUrl(encryptedUrl) {
  if (!encryptedUrl) {
    console.warn('No encrypted URL provided');
    return null;
  }
  
  return decrypt(encryptedUrl, VALIDATOR_DECRYPTION_KEY);
}

module.exports = {
  encrypt,
  decrypt,
  decryptValidatorUrl,
};
