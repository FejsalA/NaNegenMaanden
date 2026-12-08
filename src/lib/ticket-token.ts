import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from "node:crypto";

export function parseTicketSecret(value?: string) {
  if (!value || !/^[A-Za-z0-9_-]{43}$/.test(value)) return null;
  const key = Buffer.from(value, "base64url");
  return key.length === 32 && key.toString("base64url") === value ? key : null;
}

export function ticketToken(key: Buffer, orderId: string, position: number) {
  const mac = createHmac("sha256", key).update(`nanegenmaanden:ticket:v1:${orderId}:${position}`).digest("base64url");
  return `NNM1.${mac}`;
}

export function ticketTokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function emailKey(key: Buffer) {
  return createHmac("sha256", key).update("nanegenmaanden:email-payload:v1").digest();
}

export function encryptTicketEmail(key: Buffer, jobId: string, payload: string) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", emailKey(key), nonce);
  cipher.setAAD(Buffer.from(jobId));
  const ciphertext = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString("base64url");
}

export function decryptTicketEmail(key: Buffer, jobId: string, encrypted: string) {
  const bytes = Buffer.from(encrypted, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", emailKey(key), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(jobId));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}
