<?php
declare(strict_types=1);
// Router for PHP's local development server. It never serves private backend files.
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if (str_starts_with($path, '/api/') || $path === '/api') {
    require __DIR__ . '/public/index.php';
    return true;
}
http_response_code(404);
header('Content-Type: application/json');
echo '{"error":"Not found. Open the React frontend on port 5173."}';
