<?php
declare(strict_types=1);

function handleProjectRequest(PDO $db, string $method, string $path): void
{
    if (!preg_match('#^/api/applications/(\d+)/project(?:/(file))?$#', $path, $match)) return;
    $user = requireUser();
    $id = (int) $match[1];
    if ($method === 'GET' && isset($match[2])) {
        $query = $db->prepare("SELECT p.file_name, p.file_data FROM project_submissions p JOIN applications a ON a.id = p.application_id WHERE a.id = ? AND (a.user_id = ? OR EXISTS (SELECT 1 FROM company_submissions s JOIN company_profiles cp ON cp.user_id = s.company_id WHERE s.published_id = a.challenge_id AND s.kind = 'challenge' AND s.status = 'approved' AND s.company_id = ? AND cp.status = 'approved'))");
        $query->execute([$id, $user['id'], $user['id']]);
        $file = $query->fetch();
        if (!$file || $file['file_data'] === null) respond(['error' => 'File not found.'], 404);
        header('Content-Type: application/octet-stream');
        header("Content-Disposition: attachment; filename=project; filename*=UTF-8''" . rawurlencode($file['file_name']));
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: private, no-store');
        echo $file['file_data'];
        exit;
    }
    if ($method !== 'POST' || isset($match[2])) respond(['error' => 'Endpoint not found.'], 404);
    if ($user['role'] !== 'member') respond(['error' => 'Only member accounts can submit projects.'], 403);
    $body = str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'multipart/form-data') ? $_POST : requestBody();
    $description = textField($body, 'description', 10, 4000);
    $url = webUrl($body, 'projectUrl', false);
    $fileData = null; $fileName = null;
    if (isset($_FILES['projectFile']) && $_FILES['projectFile']['error'] !== UPLOAD_ERR_NO_FILE) {
        $file = $_FILES['projectFile'];
        if (!is_int($file['error']) || $file['error'] !== UPLOAD_ERR_OK || $file['size'] > 5 * 1024 * 1024 || !is_uploaded_file($file['tmp_name'])) respond(['error' => 'Choose a file up to 5 MB.'], 422);
        $extension = strtolower(pathinfo($file['name'], PATHINFO_EXTENSION));
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']);
        if (!in_array($extension, ['pdf', 'zip'], true) || !in_array($mime, ['application/pdf', 'application/zip', 'application/x-zip-compressed'], true)) respond(['error' => 'Choose a PDF or ZIP file.'], 422);
        $fileName = 'project.' . $extension;
        $fileData = file_get_contents($file['tmp_name']);
    }
    $db->beginTransaction();
    $query = $db->prepare('SELECT a.id, c.deadline > NOW() AS is_open FROM applications a JOIN challenges c ON c.id = a.challenge_id WHERE a.id = ? AND a.user_id = ? FOR UPDATE');
    $query->execute([$id, $user['id']]);
    $application = $query->fetch();
    if (!$application) { $db->rollBack(); respond(['error' => 'Application not found.'], 404); }
    if (!$application['is_open']) { $db->rollBack(); respond(['error' => 'The submission deadline has passed or a winner has been announced.'], 409); }
    $query = $db->prepare('SELECT file_name FROM project_submissions WHERE application_id = ?');
    $query->execute([$id]);
    $existingFile = $query->fetchColumn();
    if (!$url && $fileData === null && !$existingFile) { $db->rollBack(); respond(['error' => 'Add a project link or upload a PDF or ZIP file.'], 422); }
    $query = $db->prepare('INSERT INTO project_submissions (application_id, project_url, description, file_name, file_data) VALUES (?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE project_url = VALUES(project_url), description = VALUES(description), file_name = COALESCE(VALUES(file_name), file_name), file_data = COALESCE(VALUES(file_data), file_data), updated_at = CURRENT_TIMESTAMP');
    $query->execute([$id, $url, $description, $fileName, $fileData]);
    $db->commit();
    respond(['message' => 'Project submitted. You can update it until the deadline.']);
}
