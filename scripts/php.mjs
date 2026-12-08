import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const php = process.env.PHP_BIN || 'php';
const info = spawnSync(php, ['-r', 'echo json_encode([PHP_BINARY, extension_loaded("pdo_mysql")]);'], { encoding: 'utf8', windowsHide: true });
if (info.error || info.status !== 0) {
  console.error('PHP was not found. Install PHP 8.1+ or set PHP_BIN to the PHP executable path.');
  process.exit(1);
}
let binary, hasDriver;
try { [binary, hasDriver] = JSON.parse(info.stdout); }
catch { console.error('PHP could not start cleanly. Check your php.ini configuration.'); process.exit(1); }
const options = [];
if (!hasDriver && process.platform === 'win32') {
  const extension = join(dirname(binary), 'ext', 'php_pdo_mysql.dll');
  if (existsSync(extension)) options.push('-d', `extension=${extension}`);
}
if (!hasDriver && options.length === 0) {
  console.error('Enable the pdo_mysql extension in php.ini before starting the database-backed API.');
  process.exit(1);
}
const child = spawn(binary, [...options, ...process.argv.slice(2)], { stdio: 'inherit', windowsHide: true });
child.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
