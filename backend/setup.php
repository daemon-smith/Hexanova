<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/bootstrap.php';

try {
    $schemaOnly = in_array('--schema-only', $argv, true);
    $db = database($schemaOnly);
    if (!$schemaOnly) {
        $name = env('DB_NAME', 'skillup');
        $db->exec("CREATE DATABASE IF NOT EXISTS `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
        $db->exec("USE `$name`");
    }
    $schema = file_get_contents(__DIR__ . '/schema.sql');
    foreach (explode(';', $schema) as $statement) if (trim($statement) !== '') $db->exec($statement);

    require __DIR__ . '/migrate.php';
    migrate($db);
    if ($schemaOnly) {
        echo "SkillUp database schema is ready.\n";
        exit;
    }

    $catalog = json_decode(file_get_contents(__DIR__ . '/../data/catalog.json'), true, 512, JSON_THROW_ON_ERROR);
    $db->beginTransaction();
    $insert = $db->prepare('INSERT INTO challenges (id, title, category, company, requirements, prize, description, deliverables, skills, deadline) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id');
    foreach ($catalog['challenges'] as $challenge) {
        $deadline = (new DateTimeImmutable('today'))->modify('+' . (int) $challenge['daysLeft'] . ' days')->setTime(23, 59, 59);
        $insert->execute([$challenge['id'], $challenge['title'], $challenge['category'], $challenge['company'], $challenge['requirements'], $challenge['prize'], $challenge['description'], json_encode($challenge['deliverables']), json_encode($challenge['skills']), $deadline->format('Y-m-d H:i:s')]);
    }
    $insert = $db->prepare('INSERT INTO events (id, title, category, date_label, description, location, details) VALUES (?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE id = id');
    foreach ($catalog['events'] as $event) $insert->execute([$event['id'], $event['title'], $event['category'], $event['date'], $event['description'], $event['location'], $event['details']]);
    $metadata = $db->prepare('UPDATE events SET metadata = ? WHERE id = ? AND metadata IS NULL');
    foreach ($catalog['events'] as $event) {
        $extra = array_intersect_key($event, array_flip(['endDate', 'deadline', 'applicationUrl', 'sessionUrl', 'admission', 'imageUrl']));
        $metadata->execute([json_encode($extra, JSON_UNESCAPED_UNICODE), $event['id']]);
    }
    // Retire the original homepage placeholders from the public offer catalog.
    // Preserve their rows and registrations rather than deleting records.
    $retire = $db->prepare('UPDATE events SET published = 0 WHERE id = ? AND title = ?');
    foreach ([1 => 'MYEA Innovation & Entrepreneurship', 2 => 'Youth Entrepreneurship Forum 2026', 3 => 'Influence of AI in today’s world'] as $id => $title) {
        $retire->execute([$id, $title]);
    }
    $db->commit();
    echo "SkillUp database is ready. Sample challenges and events are seeded; existing records are preserved.\n";
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    fwrite(STDERR, "Database setup failed: " . $error->getMessage() . "\nCheck backend/.env and enable the pdo_mysql PHP extension.\n");
    exit(1);
}
