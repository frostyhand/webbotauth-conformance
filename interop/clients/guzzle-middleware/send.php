<?php
// Minimal Guzzle client using WebBotAuthMiddleware with the suite's Ed25519 key.
// The key is read at runtime from keys/a.private.json and never written anywhere.
declare(strict_types=1);
require __DIR__ . '/vendor/autoload.php';

use GuzzleHttp\Client;
use GuzzleHttp\HandlerStack;
use Olipayne\GuzzleWebBotAuth\WebBotAuthMiddleware;

$k = json_decode(file_get_contents(getenv('KEY')), true, 512, JSON_THROW_ON_ERROR);
// JWK "d" is the base64url 32-byte seed; the middleware takes standard base64 of the seed or secret key.
$seed = base64_decode(strtr($k['ed']['d'], '-_', '+/'), true);
$b64 = base64_encode($seed);

// The suite's Signature-Agent URL is a direct JWK Set URL (gist), so the documented
// 'jwks_uri' discovery type is the only mode the constructor accepts for it
// ('directory' requires an origin or the well-known URL).
$mode = getenv('WBA_MODE') ?: 'jwks_uri';
$stack = HandlerStack::create();
$stack->push(new WebBotAuthMiddleware($b64, $k['ed']['kid'], $k['url'], 'web-bot-auth', 300, 'sig', $mode));
$client = new Client(['handler' => $stack, 'http_errors' => false]);
$res = $client->get(getenv('TARGET'));
echo 'HTTP ', $res->getStatusCode(), ' ', trim((string) $res->getBody()), PHP_EOL;
