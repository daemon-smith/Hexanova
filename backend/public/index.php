<?php
declare(strict_types=1);
require dirname(__DIR__) . '/bootstrap.php';
require dirname(__DIR__) . '/migrate.php';
require dirname(__DIR__) . '/companies.php';
require dirname(__DIR__) . '/projects.php';

try {
    startSession();
    $path = rtrim(parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/');
    $method = $_SERVER['REQUEST_METHOD'];

    if ($method === 'GET' && $path === '/api/session') {
        if (!empty($_SESSION['user'])) {
            $query = database()->prepare('SELECT id, name, email, role FROM users WHERE id = ?');
            $query->execute([$_SESSION['user']['id']]);
            $_SESSION['user'] = $query->fetch() ?: null;
        }
        respond(['user' => $_SESSION['user'] ?? null, 'csrf' => $_SESSION['csrf']]);
    }
    if (!in_array($method, ['GET', 'POST'], true)) respond(['error' => 'Method not allowed.'], 405);
    if ($method === 'POST') verifyCsrf();
    $db = database();
    handleProjectRequest($db, $method, $path);

    if ($method === 'GET' && preg_match('#^/api/offer-images/(\d+)$#', $path, $matches)) {
        $query = $db->prepare('SELECT i.mime, i.image_data, s.company_id, s.status FROM offer_images i JOIN company_submissions s ON s.id = i.submission_id WHERE i.submission_id = ?');
        $query->execute([(int) $matches[1]]);
        $poster = $query->fetch();
        if (!$poster) respond(['error' => 'Image not found.'], 404);
        if ($poster['status'] !== 'approved') {
            $viewer = requireUser();
            if ($viewer['role'] !== 'admin' && (int) $viewer['id'] !== (int) $poster['company_id']) respond(['error' => 'Image not found.'], 404);
        }
        header('Content-Type: ' . $poster['mime']);
        header('X-Content-Type-Options: nosniff');
        header("Content-Security-Policy: default-src 'none'; sandbox");
        header('Cache-Control: private, no-store');
        echo $poster['image_data'];
        exit;
    }

    if ($method === 'GET' && $path === '/api/health') {
        $db->query('SELECT application_id FROM project_submissions LIMIT 0');
        $db->query('SELECT submission_id FROM offer_images LIMIT 0');
        respond(['status' => 'ok', 'database' => 'connected', 'features' => ['company_post_deletion', 'admin_post_deletion', 'project_submissions', 'winner_announcements', 'poster_uploads_5mb', 'member_only_participation']]);
    }

    if ($method === 'GET' && $path === '/api/challenges') {
        $rows = $db->query('SELECT id, title, category, company, requirements, prize, description, deliverables, skills, deadline, GREATEST(1, DATEDIFF(deadline, NOW())) AS daysLeft FROM challenges WHERE deadline > NOW() ORDER BY id')->fetchAll();
        foreach ($rows as &$row) {
            $row['id'] = (int) $row['id']; $row['prize'] = (int) $row['prize']; $row['daysLeft'] = (int) $row['daysLeft'];
            $row['deliverables'] = json_decode($row['deliverables'], true); $row['skills'] = json_decode($row['skills'], true);
        }
        respond(['challenges' => $rows]);
    }

    if ($method === 'GET' && $path === '/api/winners') {
        respond(['winners' => $db->query("SELECT c.id, c.title, c.company, u.name AS winner FROM applications a JOIN challenges c ON c.id = a.challenge_id JOIN users u ON u.id = a.user_id WHERE a.status = 'winner' ORDER BY c.id DESC")->fetchAll()]);
    }
    if ($method === 'GET' && $path === '/api/events') {
        respond(['events' => eventRows($db)]);
    }

    if ($method === 'POST' && in_array($path, ['/api/auth/register', '/api/auth/login'], true)) {
        $body = requestBody();
        $email = strtolower(textField($body, 'email', 3, 254));
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) respond(['error' => 'Please enter a valid email address.'], 422);
        $password = $body['password'] ?? null;
        if (!is_string($password) || strlen($password) > 72 || strlen($password) < 1 || str_contains($password, "\0")) respond(['error' => 'Please enter a valid password of up to 72 bytes.'], 422);
        throttleAuth($db);
        if ($path === '/api/auth/register') {
            $name = textField($body, 'name', 2, 100);
            if (mb_strlen($password) < 10) respond(['error' => 'Use a password with at least 10 characters.'], 422);
            $user = registerAccount($db, $body, $name, $email, $password);
        } else {
            $select = $db->prepare('SELECT id, name, email, role, password_hash FROM users WHERE email = ?');
            $select->execute([$email]);
            $user = $select->fetch();
            // Verify against a fixed hash even for unknown users to avoid a cheap timing distinction.
            $valid = password_verify($password, $user['password_hash'] ?? '$2y$12$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi.');
            if (!$user || !$valid) respond(['error' => 'Email or password is incorrect.'], 401);
            unset($user['password_hash']); $user['id'] = (int) $user['id'];
        }
        session_regenerate_id(true);
        $_SESSION['user'] = $user; $_SESSION['csrf'] = bin2hex(random_bytes(32));
        respond(['user' => $user, 'csrf' => $_SESSION['csrf']], $path === '/api/auth/register' ? 201 : 200);
    }

    if (str_starts_with($path, '/api/admin/')) {
        $admin = requireAdmin($db);
        handleCompanyReview($db, $method, $path);
        if ($method === 'GET' && $path === '/api/admin/challenges') {
            respond(['challenges' => $db->query('SELECT id, title, category, company, deadline FROM challenges ORDER BY id DESC')->fetchAll()]);
        }
        if ($method === 'POST' && preg_match('#^/api/admin/(challenges|events)/(\d+)/delete$#', $path, $matches)) {
            $table = $matches[1];
            $kind = $table === 'challenges' ? 'challenge' : 'offer';
            $id = (int) $matches[2];
            $db->beginTransaction();
            // Lock submissions first, matching company deletion's lock order.
            $query = $db->prepare('SELECT id FROM company_submissions WHERE kind = ? AND published_id = ? FOR UPDATE');
            $query->execute([$kind, $id]);
            $query->fetchAll();
            $query = $db->prepare("SELECT id FROM $table WHERE id = ? FOR UPDATE");
            $query->execute([$id]);
            if (!$query->fetch()) {
                $db->rollBack();
                respond(['error' => 'Post not found.'], 404);
            }
            $query = $db->prepare('DELETE FROM company_submissions WHERE kind = ? AND published_id = ?');
            $query->execute([$kind, $id]);
            $query = $db->prepare("DELETE FROM $table WHERE id = ?");
            $query->execute([$id]);
            $db->commit();
            respond(['message' => 'Post permanently deleted.']);
        }
        if ($method === 'POST' && preg_match('#^/api/admin/users/(\d+)/delete$#', $path, $matches)) {
            $id = (int) $matches[1];
            if ($id === (int) $admin['id']) respond(['error' => 'You cannot delete your own account.'], 409);
            $body = requestBody();
            $email = textField($body, 'confirmEmail', 3, 254);
            $db->beginTransaction();
            $query = $db->prepare('SELECT email, role FROM users WHERE id = ? FOR UPDATE');
            $query->execute([$id]); $target = $query->fetch();
            if (!$target) { $db->rollBack(); respond(['error' => 'Account not found.'], 404); }
            if ($target['role'] === 'admin') { $db->rollBack(); respond(['error' => 'Administrator accounts cannot be deleted here.'], 403); }
            if ($email !== $target['email']) { $db->rollBack(); respond(['error' => 'Enter the exact email address to confirm deletion.'], 422); }
            // Foreign keys permanently remove this user's applications and registrations.
            $query = $db->prepare('DELETE FROM users WHERE id = ?');
            $query->execute([$id]);
            $db->commit();
            respond(['message' => 'Account permanently deleted.']);
        }
        if ($method === 'GET' && $path === '/api/admin/events') respond(['events' => eventRows($db, true)]);
        if ($method === 'GET' && $path === '/api/admin/users') {
            respond(['users' => $db->query('SELECT id, name, email, role, created_at FROM users ORDER BY id DESC LIMIT 500')->fetchAll()]);
        }
    }

    if (str_starts_with($path, '/api/company/')) handleCompanyRequest($db, $method, $path);

    if ($method === 'POST' && $path === '/api/auth/logout') {
        $_SESSION = [];
        session_regenerate_id(true);
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
        respond(['user' => null, 'csrf' => $_SESSION['csrf']]);
    }

    if ($method === 'POST' && preg_match('#^/api/challenges/(\d+)/applications$#', $path, $matches)) {
        $user = requireUser();
        if ($user['role'] !== 'member') respond(['error' => 'Only member accounts can participate in Skill Challenges.'], 403);
        $body = requestBody();
        $portfolio = textField($body, 'portfolioUrl', 8, 2048);
        if (!filter_var($portfolio, FILTER_VALIDATE_URL) || !in_array(strtolower(parse_url($portfolio, PHP_URL_SCHEME) ?? ''), ['https', 'http'], true)) respond(['error' => 'Use a valid http or https portfolio URL.'], 422);
        $motivation = textField($body, 'motivation', 20, 2000);
        $select = $db->prepare('SELECT id, deadline > NOW() AS is_open FROM challenges WHERE id = ?');
        $select->execute([(int) $matches[1]]); $challenge = $select->fetch();
        if (!$challenge) respond(['error' => 'Challenge not found.'], 404);
        if (!(bool) $challenge['is_open']) respond(['error' => 'This challenge is closed.'], 409);
        $insert = $db->prepare('INSERT INTO applications (user_id, challenge_id, portfolio_url, motivation) VALUES (?, ?, ?, ?)');
        try { $insert->execute([$user['id'], $challenge['id'], $portfolio, $motivation]); }
        catch (PDOException $error) {
            if (($error->errorInfo[1] ?? 0) === 1062) respond(['error' => 'You have already applied to this challenge.'], 409);
            throw $error;
        }
        respond(['message' => 'Application submitted.', 'id' => (int) $db->lastInsertId()], 201);
    }

    if ($method === 'POST' && preg_match('#^/api/events/(\d+)/registrations$#', $path, $matches)) {
        $user = requireUser();
        $select = $db->prepare('SELECT id FROM events WHERE id = ? AND published = 1'); $select->execute([(int) $matches[1]]);
        if (!$select->fetch()) respond(['error' => 'Event not found.'], 404);
        $insert = $db->prepare('INSERT INTO event_registrations (user_id, event_id) VALUES (?, ?)');
        try { $insert->execute([$user['id'], (int) $matches[1]]); }
        catch (PDOException $error) {
            if (($error->errorInfo[1] ?? 0) === 1062) respond(['error' => 'You are already registered for this event.'], 409);
            throw $error;
        }
        respond(['message' => 'Interest registered.'], 201);
    }

    if ($method === 'GET' && $path === '/api/me/activity') {
        $user = requireUser();
        $applications = $db->prepare('SELECT a.id, c.title, c.deadline, c.deadline > NOW() AS can_submit, a.status, a.created_at, p.project_url, p.description AS project_description, p.file_name, p.updated_at AS project_updated_at FROM applications a JOIN challenges c ON c.id = a.challenge_id LEFT JOIN project_submissions p ON p.application_id = a.id WHERE a.user_id = ? ORDER BY a.created_at DESC');
        $applications->execute([$user['id']]);
        $events = $db->prepare('SELECT e.id, e.title, e.date_label AS date FROM event_registrations r JOIN events e ON e.id = r.event_id WHERE r.user_id = ? ORDER BY r.created_at DESC');
        $events->execute([$user['id']]);
        respond(['applications' => $applications->fetchAll(), 'events' => $events->fetchAll()]);
    }

    respond(['error' => 'Endpoint not found.'], 404);
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    error_log('[SkillUp] ' . $error->getMessage());
    respond(['error' => 'The service is temporarily unavailable. Please try again later.'], 503);
}
