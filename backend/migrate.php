<?php
declare(strict_types=1);

function migrate(PDO $db): void
{
    $columns = $db->query('SHOW COLUMNS FROM users')->fetchAll(PDO::FETCH_COLUMN);
    if (!in_array('role', $columns, true)) $db->exec("ALTER TABLE users ADD role VARCHAR(20) NOT NULL DEFAULT 'member'");
    $columns = $db->query('SHOW COLUMNS FROM events')->fetchAll(PDO::FETCH_COLUMN);
    if (!in_array('metadata', $columns, true)) $db->exec('ALTER TABLE events ADD metadata JSON NULL');
    if (!in_array('published', $columns, true)) $db->exec('ALTER TABLE events ADD published TINYINT(1) NOT NULL DEFAULT 1');
}

function eventRows(PDO $db, bool $admin = false): array
{
    $rows = $db->query('SELECT id, title, category, date_label AS date, description, location, details, metadata, published FROM events' . ($admin ? '' : ' WHERE published = 1') . ' ORDER BY id DESC')->fetchAll();
    foreach ($rows as &$row) {
        $extra = json_decode($row['metadata'] ?? '{}', true) ?: [];
        unset($row['metadata']);
        $row = array_merge($extra, $row);
        $row['id'] = (int) $row['id'];
        $row['published'] = (bool) $row['published'];
        $row['external'] = true;
    }
    return $rows;
}

function requireAdmin(PDO $db): array
{
    $user = requireUser();
    $query = $db->prepare('SELECT role FROM users WHERE id = ?');
    $query->execute([$user['id']]);
    if ($query->fetchColumn() !== 'admin') respond(['error' => 'Administrator access is required.'], 403);
    return $user;
}
