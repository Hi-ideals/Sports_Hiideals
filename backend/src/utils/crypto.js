import crypto from 'node:crypto';
import env from '../config/env.js';

/**
 * AES-256-GCM encryption for secrets stored in the database (OAuth refresh tokens).
 * Stored format: v1:<iv b64>:<auth tag b64>:<ciphertext b64>
 */
const getKey = () => {
  if (!/^[0-9a-f]{64}$/i.test(env.tokenEncryptionKey)) {
    throw new Error('TOKEN_ENCRYPTION_KEY must be 64 hex characters (32 bytes)');
  }
  return Buffer.from(env.tokenEncryptionKey, 'hex');
};

export const encrypt = (plainText) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), encrypted.toString('base64')].join(':');
};

export const decrypt = (payload) => {
  const [version, iv, tag, data] = String(payload).split(':');
  if (version !== 'v1' || !iv || !tag || !data) throw new Error('Unsupported encrypted payload');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(iv, 'base64'));
  decipher.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
};

export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
