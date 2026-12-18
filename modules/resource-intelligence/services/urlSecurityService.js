const crypto = require('crypto');
const net = require('net');
const { URL } = require('url');

const PRIVATE_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1', '0.0.0.0']);

function isPrivateIp(ip) {
  if (!net.isIP(ip)) return false;
  if (ip === '127.0.0.1' || ip === '::1' || ip === '0.0.0.0') return true;
  if (ip.startsWith('10.') || ip.startsWith('192.168.') || ip.startsWith('169.254.')) return true;
  const parts = ip.split('.').map(Number);
  if (parts.length === 4 && parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  if (ip.toLowerCase().startsWith('fc') || ip.toLowerCase().startsWith('fd') || ip.toLowerCase().startsWith('fe80:')) {
    return true;
  }
  return false;
}

/**
 * Validates an external URL against SSRF and scheme rules.
 * Throws an Error with statusCode 400 if invalid or unsafe.
 */
function validateExternalUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    const err = new Error('URL is required');
    err.statusCode = 400;
    throw err;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    const err = new Error('Invalid URL format');
    err.statusCode = 400;
    throw err;
  }

  if (!['http:', 'https:'].includes(parsed.protocol)) {
    const err = new Error('Only HTTP and HTTPS URLs are permitted');
    err.statusCode = 400;
    throw err;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (PRIVATE_HOSTNAMES.has(hostname) || isPrivateIp(hostname) || hostname.endsWith('.local')) {
    const err = new Error('Access to internal or private network addresses is forbidden');
    err.statusCode = 400;
    throw err;
  }

  return parsed.toString();
}

/**
 * Normalizes a URL for duplicate detection (strips utm_* params, hash, trailing slash).
 */
function normalizeUrl(rawUrl) {
  const parsed = new URL(rawUrl.trim());
  parsed.hostname = parsed.hostname.toLowerCase();
  parsed.hash = '';
  for (const key of [...parsed.searchParams.keys()]) {
    if (key.toLowerCase().startsWith('utm_') || key.toLowerCase() === 'fbclid') {
      parsed.searchParams.delete(key);
    }
  }
  let normalized = parsed.toString();
  if (normalized.endsWith('/') && parsed.pathname !== '/') {
    normalized = normalized.slice(0, -1);
  }
  return normalized;
}

/**
 * Computes a SHA-256 hash of normalized text content.
 */
function computeContentHash(content) {
  const normalized = String(content || '').replace(/\s+/g, ' ').trim().toLowerCase();
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

/**
 * Strips HTML tags and scripts safely for plain-text extraction.
 */
function sanitizeHtmlToText(html) {
  if (!html || typeof html !== 'string') return '';
  return html
    .replace(/<script\b[\s\S]*?<\/script\b[^>]*>/gi, ' ')
    .replace(/<style\b[\s\S]*?<\/style\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

module.exports = {
  validateExternalUrl,
  normalizeUrl,
  computeContentHash,
  sanitizeHtmlToText,
};
