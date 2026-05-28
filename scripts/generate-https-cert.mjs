import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { resolve, join } from 'node:path';

const certDir = resolve('certs');
const keyPath = join(certDir, 'dev-key.pem');
const certPath = join(certDir, 'dev-cert.pem');
const confPath = join(certDir, 'dev-openssl.cnf');

function localIps() {
  const nets = networkInterfaces();
  const ips = ['127.0.0.1'];
  for (const net of Object.values(nets)) {
    for (const item of net || []) {
      if (item.family === 'IPv4' && !item.internal) ips.push(item.address);
    }
  }
  return [...new Set(ips)];
}

mkdirSync(certDir, { recursive: true });
const ips = localIps();
const altIps = ips.map((ip, index) => `IP.${index + 1} = ${ip}`).join('\n');
const config = `
[req]
default_bits = 2048
prompt = no
default_md = sha256
distinguished_name = dn
x509_extensions = v3_req

[dn]
CN = localhost

[v3_req]
subjectAltName = @alt_names
keyUsage = digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth

[alt_names]
DNS.1 = localhost
${altIps}
`;
writeFileSync(confPath, config.trim() + '\n');

try {
  execFileSync('openssl', [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256',
    '-keyout', keyPath,
    '-out', certPath,
    '-days', '365',
    '-config', confPath
  ], { stdio: 'inherit' });
  console.log('\nHTTPS certificate created for:');
  console.log(['localhost', ...ips].join(', '));
  console.log('\nRun: npm run dev:https');
} catch (error) {
  console.error('\nOpenSSL tapılmadı və ya sertifikat yaradıla bilmədi.');
  console.error('Windows-da Git Bash ilə sınayın və ya mkcert quraşdırın.');
  if (!existsSync(keyPath) || !existsSync(certPath)) process.exit(1);
}
