<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function sendJson(int $status, array $data): void {
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

$configPath = __DIR__ . '/config.php';
if (!file_exists($configPath)) {
    sendJson(503, [
        'code' => 'NOT_CONFIGURED',
        'error' => 'Missing api/config.php.',
    ]);
}

$config = require $configPath;
$dbHost = (string)($config['db_host'] ?? 'localhost');
$dbName = (string)($config['db_name'] ?? '');
$dbUser = (string)($config['db_user'] ?? '');
$dbPass = (string)($config['db_pass'] ?? '');
$adminPin = (string)($config['admin_pin'] ?? '');

if (
    $dbName === '' ||
    $dbUser === '' ||
    $dbName === 'YOUR_DB_NAME' ||
    $dbUser === 'YOUR_DB_USER'
) {
    sendJson(503, [
        'code' => 'NOT_CONFIGURED',
        'error' => 'Database credentials not configured in api/config.php.',
    ]);
}

try {
    $dsn = sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', $dbHost, $dbName);
    $pdo = new PDO($dsn, $dbUser, $dbPass, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
} catch (Throwable $e) {
    sendJson(500, [
        'code' => 'DB_CONNECTION_FAILED',
        'error' => 'Could not connect to MySQL database.',
    ]);
}

function getProvidedPin(?array $body = null): string {
    if (isset($_SERVER['HTTP_X_ADMIN_PIN']) && is_string($_SERVER['HTTP_X_ADMIN_PIN'])) {
        return $_SERVER['HTTP_X_ADMIN_PIN'];
    }
    if (function_exists('getallheaders')) {
        $headers = getallheaders();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                if (strtolower((string)$k) === 'x-admin-pin' && is_string($v)) {
                    return $v;
                }
            }
        }
    }
    if (is_array($body) && isset($body['pin']) && is_string($body['pin'])) {
        return $body['pin'];
    }
    return '';
}

function requireValidPin(string $expectedPin, ?array $body = null): void {
    if ($expectedPin === '') {
        sendJson(403, [
            'code' => 'PIN_NOT_CONFIGURED',
            'error' => 'Admin PIN is not configured in api/config.php.',
        ]);
    }
    $provided = getProvidedPin($body);
    if ($provided === '' || !hash_equals($expectedPin, $provided)) {
        usleep(300000); // 300ms delay to slow brute-force attempts
        sendJson(401, [
            'code' => 'INVALID_PIN',
            'error' => 'Incorrect PIN.',
        ]);
    }
}

function normalizeRecord($raw): ?array {
    if (!is_array($raw)) {
        return null;
    }
    if (empty($raw['players']) || !is_array($raw['players'])) {
        return null;
    }
    if (!isset($raw['rounds']) || !is_array($raw['rounds'])) {
        return null;
    }

    $players = [];
    foreach (array_values($raw['players']) as $idx => $name) {
        $text = trim((string)$name);
        $players[] = $text !== '' ? $text : 'Player ' . ($idx + 1);
    }

    $numPlayers = count($players);
    $rate = isset($raw['rate']) && is_numeric($raw['rate']) ? (float)$raw['rate'] : 1.0;

    $rounds = [];
    foreach ($raw['rounds'] as $row) {
        $cells = is_array($row) ? array_values($row) : [];
        $cleanRow = [];
        $hasNonZero = false;
        for ($col = 0; $col < $numPlayers; $col++) {
            $val = isset($cells[$col]) && is_numeric($cells[$col]) ? (float)$cells[$col] : 0.0;
            $rounded = round($val, 10);
            if ($rounded != 0.0) {
                $hasNonZero = true;
            }
            $cleanRow[] = $rounded;
        }
        if ($hasNonZero) {
            $rounds[] = $cleanRow;
        }
    }

    if (count($rounds) === 0) {
        return null;
    }

    $totals = array_fill(0, $numPlayers, 0.0);
    foreach ($rounds as $round) {
        for ($col = 0; $col < $numPlayers; $col++) {
            $totals[$col] = round($totals[$col] + $round[$col], 10);
        }
    }

    $payments = [];
    for ($i = 0; $i < $numPlayers; $i++) {
        $diff = 0.0;
        for ($j = 0; $j < $numPlayers; $j++) {
            if ($j !== $i) {
                $diff += $totals[$j] - $totals[$i];
            }
        }
        $payments[] = round($diff * $rate, 10);
    }

    $recordedAt = isset($raw['recordedAt']) && is_string($raw['recordedAt']) && $raw['recordedAt'] !== ''
        ? substr($raw['recordedAt'], 0, 40)
        : gmdate('Y-m-d\TH:i:s\Z');

    $date = isset($raw['date']) && is_string($raw['date']) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $raw['date'])
        ? $raw['date']
        : substr($recordedAt, 0, 10);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) {
        $date = gmdate('Y-m-d');
    }

    $id = isset($raw['id']) && is_string($raw['id']) && $raw['id'] !== ''
        ? substr(preg_replace('/[^a-zA-Z0-9._-]/', '-', $raw['id']), 0, 64)
        : $date . '_' . bin2hex(random_bytes(4));

    $filename = isset($raw['filename']) && is_string($raw['filename']) && $raw['filename'] !== ''
        ? $raw['filename']
        : 'rummikub-' . $id . '.json';

    return [
        'id' => $id,
        'filename' => $filename,
        'date' => $date,
        'recordedAt' => $recordedAt,
        'numPlayers' => $numPlayers,
        'players' => $players,
        'rate' => round($rate, 10),
        'rounds' => $rounds,
        'totals' => $totals,
        'payments' => $payments,
    ];
}

function handleUpdateRecord(PDO $pdo, array $rawRecord): void {
    $norm = normalizeRecord($rawRecord);
    if ($norm === null || empty($rawRecord['id'])) {
        sendJson(400, [
            'code' => 'INVALID_RECORD',
            'error' => 'Invalid record data. Keep at least one non-zero round.',
        ]);
    }

    try {
        $check = $pdo->prepare('SELECT id FROM game_records WHERE id = :id');
        $check->execute([':id' => $norm['id']]);
        if (!$check->fetch()) {
            sendJson(404, [
                'code' => 'NOT_FOUND',
                'error' => 'Record not found.',
            ]);
        }

        $stmt = $pdo->prepare(
            'UPDATE game_records
             SET game_date = :game_date,
                 recorded_at = :recorded_at,
                 num_players = :num_players,
                 rate = :rate,
                 payload = :payload
             WHERE id = :id'
        );
        $stmt->execute([
            ':id' => $norm['id'],
            ':game_date' => $norm['date'],
            ':recorded_at' => $norm['recordedAt'],
            ':num_players' => $norm['numPlayers'],
            ':rate' => $norm['rate'],
            ':payload' => json_encode($norm, JSON_UNESCAPED_UNICODE),
        ]);

        sendJson(200, [
            'updated' => true,
            'record' => $norm,
        ]);
    } catch (Throwable $e) {
        sendJson(500, [
            'code' => 'DB_WRITE_FAILED',
            'error' => 'Could not update record in MySQL.',
        ]);
    }
}

function handleDeleteRecord(PDO $pdo, string $id): void {
    $cleanId = trim($id);
    if ($cleanId === '') {
        sendJson(400, ['error' => 'Missing record id.']);
    }

    try {
        $stmt = $pdo->prepare('DELETE FROM game_records WHERE id = :id');
        $stmt->execute([':id' => $cleanId]);
        if ($stmt->rowCount() === 0) {
            sendJson(404, [
                'code' => 'NOT_FOUND',
                'error' => 'Record not found.',
            ]);
        }

        sendJson(200, [
            'deleted' => true,
            'id' => $cleanId,
        ]);
    } catch (Throwable $e) {
        sendJson(500, [
            'code' => 'DB_WRITE_FAILED',
            'error' => 'Could not delete record from MySQL.',
        ]);
    }
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    try {
        $stmt = $pdo->query('SELECT payload FROM game_records ORDER BY recorded_at DESC');
        $records = [];
        while ($row = $stmt->fetch()) {
            $decoded = json_decode((string)$row['payload'], true);
            if (is_array($decoded)) {
                $records[] = $decoded;
            }
        }
        sendJson(200, [
            'records' => $records,
            'pinConfigured' => $adminPin !== '',
        ]);
    } catch (Throwable $e) {
        sendJson(500, [
            'code' => 'DB_READ_FAILED',
            'error' => 'Could not load records. Make sure you ran schema.sql in phpMyAdmin.',
        ]);
    }
}

$rawBody = file_get_contents('php://input');
$decoded = json_decode($rawBody !== false ? $rawBody : '', true);

if ($method === 'PUT') {
    if (!is_array($decoded)) {
        sendJson(400, ['error' => 'Invalid JSON body.']);
    }
    requireValidPin($adminPin, $decoded);
    $recordData = isset($decoded['record']) && is_array($decoded['record']) ? $decoded['record'] : $decoded;
    handleUpdateRecord($pdo, $recordData);
}

if ($method === 'DELETE') {
    $bodyArr = is_array($decoded) ? $decoded : null;
    requireValidPin($adminPin, $bodyArr);
    $id = isset($_GET['id']) && is_string($_GET['id'])
        ? $_GET['id']
        : (is_array($bodyArr) && isset($bodyArr['id']) ? (string)$bodyArr['id'] : '');
    handleDeleteRecord($pdo, $id);
}

if ($method === 'POST') {
    if (!is_array($decoded)) {
        sendJson(400, ['error' => 'Invalid JSON body.']);
    }

    $action = isset($decoded['action']) && is_string($decoded['action']) ? $decoded['action'] : 'create';

    if ($action === 'verify_pin') {
        requireValidPin($adminPin, $decoded);
        sendJson(200, ['valid' => true]);
    }

    if ($action === 'update') {
        requireValidPin($adminPin, $decoded);
        $recordData = isset($decoded['record']) && is_array($decoded['record']) ? $decoded['record'] : [];
        handleUpdateRecord($pdo, $recordData);
    }

    if ($action === 'delete') {
        requireValidPin($adminPin, $decoded);
        $id = isset($decoded['id']) ? (string)$decoded['id'] : '';
        handleDeleteRecord($pdo, $id);
    }

    // Default POST: create new record(s) from Game page (no PIN required)
    $incoming = isset($decoded['records']) && is_array($decoded['records'])
        ? $decoded['records']
        : [$decoded];

    $normalizedList = [];
    foreach ($incoming as $item) {
        $norm = normalizeRecord($item);
        if ($norm !== null) {
            $normalizedList[] = $norm;
        }
    }

    if (count($normalizedList) === 0) {
        sendJson(400, ['error' => 'No valid game records provided.']);
    }

    try {
        $sql = 'INSERT INTO game_records (id, game_date, recorded_at, num_players, rate, payload)
                VALUES (:id, :game_date, :recorded_at, :num_players, :rate, :payload)
                ON DUPLICATE KEY UPDATE
                  game_date = VALUES(game_date),
                  recorded_at = VALUES(recorded_at),
                  num_players = VALUES(num_players),
                  rate = VALUES(rate),
                  payload = VALUES(payload)';
        $stmt = $pdo->prepare($sql);

        $pdo->beginTransaction();
        foreach ($normalizedList as $rec) {
            $stmt->execute([
                ':id' => $rec['id'],
                ':game_date' => $rec['date'],
                ':recorded_at' => $rec['recordedAt'],
                ':num_players' => $rec['numPlayers'],
                ':rate' => $rec['rate'],
                ':payload' => json_encode($rec, JSON_UNESCAPED_UNICODE),
            ]);
        }
        $pdo->commit();

        sendJson(201, [
            'saved' => count($normalizedList),
            'records' => $normalizedList,
        ]);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        sendJson(500, [
            'code' => 'DB_WRITE_FAILED',
            'error' => 'Could not save record to MySQL. Make sure you ran schema.sql in phpMyAdmin.',
        ]);
    }
}

sendJson(405, ['error' => 'Method not allowed.']);
