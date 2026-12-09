<?php
declare(strict_types=1);

function webUrl(array $body, string $key, bool $required = true): ?string
{
    if (!$required && ($body[$key] ?? '') === '') return null;
    $url = textField($body, $key, 8, 2048);
    if (!filter_var($url, FILTER_VALIDATE_URL) || !in_array(strtolower(parse_url($url, PHP_URL_SCHEME) ?? ''), ['http', 'https'], true)) {
        respond(['error' => "Provide a valid HTTP or HTTPS URL for $key."], 422);
    }
    return $url;
}

function registerAccount(PDO $db, array $body, string $name, string $email, string $password): array
{
    $role = array_key_exists('accountType', $body) ? $body['accountType'] : 'member';
    if (!in_array($role, ['member', 'company'], true)) respond(['error' => 'Choose Member or Company.'], 422);
    if ($role === 'company') {
        $companyName = textField($body, 'companyName', 2, 150);
        $website = webUrl($body, 'website');
    }
    $hash = password_hash($password, PASSWORD_BCRYPT, ['cost' => 12]);
    $db->beginTransaction();
    try {
        $insert = $db->prepare('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)');
        $insert->execute([$name, $email, $hash, $role]);
    } catch (PDOException $error) {
        if (($error->errorInfo[1] ?? 0) !== 1062) throw $error;
        $db->rollBack();
        respond(['error' => 'An account with this email already exists. Please sign in.'], 409);
    }
    $id = (int) $db->lastInsertId();
    if ($role === 'company') {
        $insert = $db->prepare('INSERT INTO company_profiles (user_id, company_name, website) VALUES (?, ?, ?)');
        $insert->execute([$id, $companyName, $website]);
    }
    $db->commit();
    return ['id' => $id, 'name' => $name, 'email' => $email, 'role' => $role];
}

function submissionDate(array $body, string $key): string
{
    $date = textField($body, $key, 10, 10);
    $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
    if (!$parsed || $parsed->format('Y-m-d') !== $date || $date < date('Y-m-d') || $date > '9999-12-31') {
        respond(['error' => "Choose today or a future date for $key."], 422);
    }
    return $date;
}

function submissionPayload(array $body, string $kind): array
{
    $categories = $kind === 'challenge'
        ? ['UI/UX Design', 'Frontend & Web', 'System and Backend', 'Full Stack']
        : ['Hackathons', 'Events', 'Webinars'];
    $category = $body['category'] ?? '';
    if (!in_array($category, $categories, true)) respond(['error' => 'Choose a valid category.'], 422);
    $payload = [
        'title' => textField($body, 'title', 3, 200),
        'category' => $category,
        'description' => textField($body, 'description', 10, 2000),
    ];
    if ($kind === 'offer') return $payload + [
        'date' => submissionDate($body, 'date'),
        'location' => textField($body, 'location', 2, 255),
        'details' => textField($body, 'details', 10, 2500),
        'applicationUrl' => webUrl($body, 'applicationUrl', false),
        'imageUrl' => webUrl($body, 'imageUrl', false),
    ];

    $prize = filter_var($body['prize'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 4294967295]]);
    if ($prize === false) respond(['error' => 'Enter a positive whole-number prize in MMK.'], 422);
    $payload += [
        'requirements' => textField($body, 'requirements', 2, 255),
        'prize' => $prize,
        'deadline' => submissionDate($body, 'deadline'),
    ];
    foreach (['deliverables', 'skills'] as $field) {
        $items = preg_split('/\R/u', textField($body, $field, 1, 800));
        $payload[$field] = array_values(array_filter(array_map('trim', $items), static fn ($item) => $item !== ''));
    }
    return $payload;
}

function handleCompanyRequest(PDO $db, string $method, string $path): never
{
    $user = requireUser();
    if ($user['role'] !== 'company') respond(['error' => 'A company account is required.'], 403);
    $lookup = $db->prepare('SELECT company_name, website, status FROM company_profiles WHERE user_id = ?');
    $lookup->execute([$user['id']]);
    $profile = $lookup->fetch();
    if (!$profile) respond(['error' => 'Company profile not found.'], 404);

    if ($method === 'GET' && $path === '/api/company/dashboard') {
        $posts = $db->prepare("SELECT id, kind, JSON_UNQUOTE(JSON_EXTRACT(payload, '$.title')) AS title, status, published_id FROM company_submissions WHERE company_id = ? ORDER BY id DESC");
        $posts->execute([$user['id']]);
        $applications = [];
        if ($profile['status'] === 'approved') {
            $query = $db->prepare("SELECT a.id, a.challenge_id, c.title, u.name, a.portfolio_url, a.motivation, a.status, a.created_at, p.project_url, p.description AS project_description, p.file_name, p.updated_at AS project_updated_at
                FROM company_submissions s JOIN challenges c ON s.published_id = c.id
                JOIN applications a ON a.challenge_id = c.id JOIN users u ON a.user_id = u.id
                LEFT JOIN project_submissions p ON p.application_id = a.id
                WHERE s.company_id = ? AND s.kind = 'challenge' AND s.status = 'approved' ORDER BY a.id DESC");
            $query->execute([$user['id']]);
            $applications = $query->fetchAll();
        }
        respond(['profile' => $profile, 'posts' => $posts->fetchAll(), 'applications' => $applications]);
    }
    if ($method === 'POST' && preg_match('#^/api/company/applications/(\d+)/winner$#', $path, $matches)) {
        if ($profile['status'] !== 'approved') respond(['error' => 'An approved company account is required.'], 403);
        $db->beginTransaction();
        $query = $db->prepare("SELECT s.published_id FROM company_submissions s JOIN applications a ON a.challenge_id = s.published_id WHERE s.company_id = ? AND s.kind = 'challenge' AND s.status = 'approved' AND a.id = ? FOR UPDATE");
        $query->execute([$user['id'], (int) $matches[1]]);
        $challengeId = $query->fetchColumn();
        if (!$challengeId) { $db->rollBack(); respond(['error' => 'Application not found.'], 404); }
        $query = $db->prepare('SELECT application_id FROM project_submissions WHERE application_id = ?');
        $query->execute([(int) $matches[1]]);
        if (!$query->fetch()) { $db->rollBack(); respond(['error' => 'This applicant must submit a project before being selected as winner.'], 409); }
        $query = $db->prepare("SELECT id FROM applications WHERE challenge_id = ? AND status = 'winner' FOR UPDATE");
        $query->execute([$challengeId]);
        if ($query->fetch()) { $db->rollBack(); respond(['error' => 'A winner has already been announced for this challenge.'], 409); }
        $query = $db->prepare('UPDATE challenges SET deadline = LEAST(deadline, NOW()) WHERE id = ?');
        $query->execute([$challengeId]);
        $query = $db->prepare("UPDATE applications SET status = 'winner' WHERE id = ? AND challenge_id = ?");
        $query->execute([(int) $matches[1], $challengeId]);
        $db->commit();
        respond(['message' => 'Winner announced. Applications for this challenge are now closed.']);
    }
    if ($method === 'POST' && $path === '/api/company/submissions') {
        if ($profile['status'] !== 'approved') respond(['error' => 'Your company needs admin approval before submitting posts.'], 403);
        $multipart = str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'multipart/form-data');
        $body = $multipart ? $_POST : requestBody();
        $image = null;
        if ($multipart && isset($_FILES['poster']) && $_FILES['poster']['error'] !== UPLOAD_ERR_NO_FILE) {
            $file = $_FILES['poster'];
            if (!is_int($file['error']) || $file['error'] !== UPLOAD_ERR_OK || $file['size'] > 5 * 1024 * 1024 || !is_uploaded_file($file['tmp_name'])) respond(['error' => 'Choose an image smaller than 5 MB.'], 422);
            $info = @getimagesize($file['tmp_name']);
            if (!$info || !in_array($info['mime'], ['image/jpeg', 'image/png', 'image/webp'], true) || $info[0] > 8000 || $info[1] > 8000) respond(['error' => 'Choose a JPG, PNG, or WebP image up to 8000 pixels per side.'], 422);
            $image = ['mime' => $info['mime'], 'data' => file_get_contents($file['tmp_name'])];
        }
        $kind = $body['kind'] ?? '';
        if (!in_array($kind, ['challenge', 'offer'], true)) respond(['error' => 'Choose Challenge or Info Offer.'], 422);
        $payload = submissionPayload($body, $kind);
        if ($image && $kind !== 'offer') respond(['error' => 'Posters are supported for Info Offers only.'], 422);
        $db->beginTransaction();
        $insert = $db->prepare('INSERT INTO company_submissions (company_id, kind, payload) VALUES (?, ?, ?)');
        $insert->execute([$user['id'], $kind, json_encode($payload, JSON_THROW_ON_ERROR)]);
        $submissionId = (int) $db->lastInsertId();
        if ($image) {
            $insert = $db->prepare('INSERT INTO offer_images (submission_id, mime, image_data) VALUES (?, ?, ?)');
            $insert->execute([$submissionId, $image['mime'], $image['data']]);
            $payload['imageUrl'] = '/api/offer-images/' . $submissionId;
            $update = $db->prepare('UPDATE company_submissions SET payload = ? WHERE id = ?');
            $update->execute([json_encode($payload, JSON_THROW_ON_ERROR), $submissionId]);
        }
        $db->commit();
        respond(['message' => 'Submitted for admin review.'], 201);
    }
    if ($method === 'POST' && preg_match('#^/api/company/submissions/(\d+)/delete$#', $path, $matches)) {
        $db->beginTransaction();
        $query = $db->prepare('SELECT kind, published_id FROM company_submissions WHERE id = ? AND company_id = ? FOR UPDATE');
        $query->execute([(int) $matches[1], $user['id']]);
        $post = $query->fetch();
        if (!$post) {
            $db->rollBack();
            respond(['error' => 'Post not found.'], 404);
        }
        if ($post['published_id'] !== null) {
            $table = $post['kind'] === 'challenge' ? 'challenges' : 'events';
            // Related applications or registrations are removed by foreign-key cascades.
            $query = $db->prepare("DELETE FROM $table WHERE id = ?");
            $query->execute([$post['published_id']]);
        }
        $query = $db->prepare('DELETE FROM company_submissions WHERE id = ? AND company_id = ?');
        $query->execute([(int) $matches[1], $user['id']]);
        $db->commit();
        respond(['message' => 'Post permanently deleted.']);
    }
    respond(['error' => 'Endpoint not found.'], 404);
}

function handleCompanyReview(PDO $db, string $method, string $path): void
{
    if ($method === 'GET' && $path === '/api/admin/company-review') {
        $companies = $db->query("SELECT p.user_id, p.company_name, p.website, u.email FROM company_profiles p JOIN users u ON u.id = p.user_id WHERE p.status = 'pending' AND u.role = 'company' ORDER BY p.user_id")->fetchAll();
        $posts = $db->query("SELECT s.id, s.kind, s.payload, p.company_name FROM company_submissions s JOIN company_profiles p ON p.user_id = s.company_id WHERE s.status = 'pending' ORDER BY s.id")->fetchAll();
        foreach ($posts as &$post) $post['payload'] = json_decode($post['payload'], true, 32, JSON_THROW_ON_ERROR);
        respond(['companies' => $companies, 'posts' => $posts]);
    }
    if ($method !== 'POST' || !preg_match('#^/api/admin/company-review/(companies|posts)/(\d+)$#', $path, $match)) return;
    $decision = requestBody()['decision'] ?? '';
    if (!in_array($decision, ['approved', 'rejected'], true)) respond(['error' => 'Choose Approve or Reject.'], 422);
    $id = (int) $match[2];

    if ($match[1] === 'companies') {
        $query = $db->prepare("UPDATE company_profiles p JOIN users u ON u.id = p.user_id SET p.status = ? WHERE p.user_id = ? AND p.status = 'pending' AND u.role = 'company'");
        $query->execute([$decision, $id]);
        if (!$query->rowCount()) respond(['error' => 'This company is no longer pending review.'], 409);
        respond(['message' => 'Company ' . $decision . '.']);
    }

    $db->beginTransaction();
    $query = $db->prepare('SELECT s.kind, s.payload, s.status, p.company_name, p.status AS company_status FROM company_submissions s JOIN company_profiles p ON p.user_id = s.company_id WHERE s.id = ? FOR UPDATE');
    $query->execute([$id]);
    $post = $query->fetch();
    if (!$post || $post['status'] !== 'pending' || $post['company_status'] !== 'approved') {
        $db->rollBack();
        respond(['error' => 'This submission is no longer eligible for review.'], 409);
    }
    $publishedId = null;
    if ($decision === 'approved') {
        $payload = json_decode($post['payload'], true, 32, JSON_THROW_ON_ERROR);
        if (($payload['deadline'] ?? $payload['date']) < date('Y-m-d')) {
            $db->rollBack();
            respond(['error' => 'This date has passed. Reject this post so the company can submit an updated one.'], 409);
        }
        $publishedId = publishCompanyPost($db, $post, $payload);
    }
    $query = $db->prepare('UPDATE company_submissions SET status = ?, published_id = ? WHERE id = ?');
    $query->execute([$decision, $publishedId, $id]);
    $db->commit();
    respond(['message' => $decision === 'approved' ? 'Post published.' : 'Post rejected.']);
}

function publishCompanyPost(PDO $db, array $post, array $payload): int
{
    if ($post['kind'] === 'challenge') {
        $query = $db->prepare('INSERT INTO challenges (title, category, company, requirements, prize, description, deliverables, skills, deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
        $query->execute([$payload['title'], $payload['category'], $post['company_name'], $payload['requirements'], $payload['prize'], $payload['description'], json_encode($payload['deliverables'], JSON_THROW_ON_ERROR), json_encode($payload['skills'], JSON_THROW_ON_ERROR), $payload['deadline'] . ' 23:59:59']);
    } else {
        $query = $db->prepare('INSERT INTO events (title, category, date_label, description, location, details, metadata, published) VALUES (?, ?, ?, ?, ?, ?, ?, 1)');
        $metadata = json_encode(['endDate' => $payload['date'], 'applicationUrl' => $payload['applicationUrl'], 'imageUrl' => $payload['imageUrl'] ?? null], JSON_THROW_ON_ERROR);
        $details = 'Organised by' . "\n" . $post['company_name'] . "\n\n" . 'About this offer' . "\n" . $payload['details'];
        $query->execute([$payload['title'], $payload['category'], $payload['date'], $payload['description'], $payload['location'], $details, $metadata]);
    }
    return (int) $db->lastInsertId();
}
