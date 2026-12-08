<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/bootstrap.php';
// Grant administrator access only through an explicit local CLI action.
$email = $argv[1] ?? '';
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) { fwrite(STDERR, "Usage: npm run admin:grant -- your-account@example.com\nCreate your account on the website first.\n"); exit(1); }
try {
    $db = database();
    $query = $db->prepare("UPDATE users SET role = 'admin' WHERE email = ?");
    $query->execute([strtolower($email)]);
    $query = $db->prepare('SELECT id FROM users WHERE email = ?');
    $query->execute([strtolower($email)]);
    if (!$query->fetchColumn()) { fwrite(STDERR, "Account not found. Register on the website first.\n"); exit(1); }
    echo "Administrator access granted. Refresh the website or sign in again.\n";
} catch (Throwable $error) { fwrite(STDERR, "Could not grant access. Run db:setup and check your database configuration.\n"); exit(1); }
