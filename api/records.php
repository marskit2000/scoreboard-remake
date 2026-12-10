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
        sendJson(200, ['records' => $records]);
    } catch (Throwable $e) {
        sendJson(500, [
            'code' => 'DB_READ_FAILED',
            'error' => 'Could not load records. Make sure you ran schema.sql in phpMyAdmin.',
        ]);
    }
}

if ($method === 'POST') {
    $body = file_get_contents('php://input');
    $decoded = json_decode($body !== false ? $body : '', true);

    if (!is_array($decoded)) {
        sendJson(400, ['error' => 'Invalid JSON body.']);
    }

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
