// -----------------------------------------------------------------------------
// Minimal HTTP(S) layer for the Elmax APIs, on node:http / node:https.
//
// Why not fetch(): the local API of an Elmax panel serves a self-signed
// certificate. Like Home Assistant, the integration fetches that certificate
// once (trust on first use) and then trusts ONLY it: node:https takes it as
// `ca`, the hostname check is skipped (the certificate names the panel, not
// the LAN address), and any other certificate is refused before a PIN leaves
// the container.
//
// The clients receive this layer as a dependency: the tests inject a fake one
// and never touch the network.
// -----------------------------------------------------------------------------

import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';

const DEFAULT_TIMEOUT_MS = 15_000;

/**
 * Send one request and resolve `{ status, body }`, `body` being the parsed
 * JSON (or `null` when the answer is empty or not JSON).
 *
 * @param {object} request
 * @param {string} request.method
 * @param {string} request.url
 * @param {Record<string, string>} [request.headers]
 * @param {unknown} [request.body] serialized as JSON
 * @param {string} [request.certificate] PEM of the only certificate to trust
 * @param {number} [request.timeoutMs]
 */
export function httpRequest({
  method,
  url,
  headers = {},
  body,
  certificate,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  const target = new URL(url);
  const isHttps = target.protocol === 'https:';
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const options = {
    method,
    headers: {
      ...headers,
      ...(payload === undefined ? {} : { 'Content-Length': Buffer.byteLength(payload) }),
    },
    timeout: timeoutMs,
  };
  if (isHttps && certificate) {
    options.ca = certificate;
    // The pinned certificate IS the identity: its subject never matches the
    // LAN address the user typed.
    options.checkServerIdentity = () => undefined;
  }

  return new Promise((resolve, reject) => {
    const req = (isHttps ? https : http).request(target, options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let parsed = null;
        if (text.trim() !== '') {
          try {
            parsed = JSON.parse(text);
          } catch {
            parsed = null;
          }
        }
        resolve({ status: res.statusCode, body: parsed });
      });
      res.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error(`Request timed out after ${timeoutMs} ms`)));
    req.on('error', reject);
    if (payload !== undefined) {
      req.write(payload);
    }
    req.end();
  });
}

/**
 * Read the certificate a TLS server presents, WITHOUT sending anything: the
 * first step of the trust-on-first-use of the panel's self-signed
 * certificate. Resolves its PEM.
 */
export function fetchServerCertificate(host, port, timeoutMs = DEFAULT_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      { host, port, rejectUnauthorized: false, timeout: timeoutMs },
      () => {
        const certificate = socket.getPeerCertificate();
        socket.end();
        if (!certificate?.raw) {
          reject(new Error('The panel presented no certificate'));
          return;
        }
        const base64 = certificate.raw
          .toString('base64')
          .match(/.{1,64}/g)
          .join('\n');
        resolve(`-----BEGIN CERTIFICATE-----\n${base64}\n-----END CERTIFICATE-----\n`);
      },
    );
    socket.on('timeout', () => socket.destroy(new Error('Connection timed out')));
    socket.on('error', reject);
  });
}
