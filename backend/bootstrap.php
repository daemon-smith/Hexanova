<?php
declare(strict_types=1);

// Environment variables take priority over the local, untracked .env file.
$environmentFile = __DIR__ . '/.env';
if (is_file($environmentFile)) {
    foreach (file($environmentFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || str_starts_with($line, '#') || !str_contains($line, '=')) continue;
        [$key, $value] = explode('=', $line, 2);
        $key = trim($key);
        if (getenv($key) === false) putenv($key . '=' . trim(trim($value), "\"'"));
    }
}

date_default_timezone_set('Asia/Yangon');

function env(string $key, string $fallback = ''): string
{
    $value = getenv($key);
    return $value === false ? $fallback : $value;
}

function database(bool $selectDatabase = true): PDO
{
    $name = env('DB_NAME', 'skillup');
    if (!preg_match('/^[a-zA-Z0-9_]+$/', $name)) throw new RuntimeException('Invalid database name.');
    $dsn = 'mysql:host=' . env('DB_HOST', '127.0.0.1') . ';port=' . env('DB_PORT', '3306') . ';charset=utf8mb4';
    if ($selectDatabase) $dsn .= ';dbname=' . $name;
    $pdo = new PDO($dsn, env('DB_USER', 'root'), env('DB_PASSWORD'), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $pdo->exec("SET time_zone = '+06:30'");
    return $pdo;
}

function respond(array $body, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function requestBody(): array
{
    if ((int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 16384) respond(['error' => 'Request is too large.'], 413);
    $raw = file_get_contents('php://input', false, null, 0, 16385);
    if (strlen($raw) > 16384) respond(['error' => 'Request is too large.'], 413);
    if ($raw === '') return [];
    try { $body = json_decode($raw, true, 32, JSON_THROW_ON_ERROR); }
    catch (JsonException) { respond(['error' => 'Invalid JSON body.'], 400); }
    if (!is_array($body) || array_is_list($body)) respond(['error' => 'Expected a JSON object.'], 400);
    return $body;
}

function textField(array $body, string $key, int $min, int $max): string
{
    if (!isset($body[$key]) || !is_string($body[$key])) respond(['error' => 'Please provide a valid ' . $key . '.'], 422);
    $value = trim($body[$key]);
    if (mb_strlen($value) < $min || mb_strlen($value) > $max) respond(['error' => $key . ' must be between ' . $min . ' and ' . $max . ' characters.'], 422);
    return $value;
}

function startSession(): void
{
    $storage = __DIR__ . '/storage/sessions';
    if (!is_dir($storage) && !mkdir($storage, 0700, true) && !is_dir($storage)) throw new RuntimeException('Session storage is unavailable.');
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_save_path($storage);
    session_name('skillup_session');
    session_set_cookie_params([
        'lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax',
        'secure' => env('SESSION_SECURE') === 'true' || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off'),
    ]);
    session_start();
    if (!isset($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
}

function verifyCsrf(): void
{
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if ($token === '' || !hash_equals($_SESSION['csrf'], $token)) respond(['error' => 'Your session has expired. Refresh the page and try again.'], 403);
}

function requireUser(): array
{
    if (empty($_SESSION['user'])) respond(['error' => 'Please sign in to continue.'], 401);
    $query = database()->prepare('SELECT id, name, email, role FROM users WHERE id = ?');
    $query->execute([$_SESSION['user']['id']]);
    $user = $query->fetch();
    if (!$user) {
        unset($_SESSION['user']);
        respond(['error' => 'This account is no longer available. Please sign in again.'], 401);
    }
    $_SESSION['user'] = $user;
    return $_SESSION['user'];
}

function throttleAuth(PDO $db): void
{
    // Persistent per-IP throttling, including when cookies are cleared.
    $key = hash('sha256', $_SERVER['REMOTE_ADDR'] ?? 'unknown');
    $statement = $db->prepare('INSERT INTO auth_attempts (attempt_key, attempts, window_started) VALUES (?, 1, NOW()) ON DUPLICATE KEY UPDATE attempts = IF(window_started < DATE_SUB(NOW(), INTERVAL 15 MINUTE), 1, attempts + 1), window_started = IF(window_started < DATE_SUB(NOW(), INTERVAL 15 MINUTE), NOW(), window_started)');
    $statement->execute([$key]);
    $statement = $db->prepare('SELECT attempts FROM auth_attempts WHERE attempt_key = ?');
    $statement->execute([$key]);
    if ((int) $statement->fetchColumn() > 20) {
        header('Retry-After: 900');
        respond(['error' => 'Too many sign-in attempts. Please try again in 15 minutes.'], 429);
    }
}
