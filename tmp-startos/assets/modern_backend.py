"""Read-only Bitcoin Core 29.5:2 integration via cookie auth.
Never runs a mutating Bitcoin RPC. Mounted Bitcoin files are never modified.
Credentials stay inside the service; never argv, env, health output, or logs.
"""
import base64
import json
import os
from pathlib import Path
import re
import socket
import signal
import subprocess
import sys
import tempfile
import threading
import time
from urllib.parse import quote, quote_plus
from urllib.request import Request, urlopen

REQUIRED = {'pubrawtx', 'pubhashtx', 'pubsequence', 'pubrawblock'}
# Read-only probes only. History uses getblockhash + getblock (verbosity 0).
READ_METHODS = {
    'getblockchaininfo',
    'getindexinfo',
    'getzmqnotifications',
    'getblockhash',
    'getblock',
}
COOKIE_PATH = Path('/mnt/bitcoind/.cookie')
# Counterparty first mainnet block height used as archival history probe.
HISTORY_HEIGHT = 278270

class NotReady(Exception):
    pass


def credentials(path=COOKIE_PATH):
    """Parse Bitcoin Core cookie (__cookie__:secret). Reject injection/malformed."""
    try:
        raw = Path(path).read_text().strip()
    except OSError:
        raise NotReady(
            'Bitcoin RPC cookie is unavailable on the read-only mount. '
            'Confirm Bitcoin is running and this package mounts its main volume read-only. '
            'Do not share credentials.'
        ) from None
    if ':' not in raw:
        raise NotReady('Bitcoin RPC cookie is malformed. Do not share credentials.')
    user, password = raw.split(':', 1)
    # Cookie user is typically __cookie__; password is hex. Keep charset tight.
    if not re.fullmatch(r'[A-Za-z0-9_]+', user) or not re.fullmatch(r'[A-Za-z0-9_=-]+', password):
        raise NotReady(
            'Bitcoin RPC cookie failed validation. Do not share credentials.'
        )
    if len(password) < 16:
        raise NotReady('Bitcoin RPC cookie secret is too short. Do not share credentials.')
    return user, password


def rpc(host, port, auth, method, params=None):
    if method not in READ_METHODS:
        raise ValueError('Read-only RPC method required')
    body = {
        'jsonrpc': '1.0',
        'id': 'readiness',
        'method': method,
        'params': [] if params is None else params,
    }
    request = Request(
        f'http://{host}:{port}/',
        data=json.dumps(body).encode(),
        headers={
            'Authorization': 'Basic '
            + base64.b64encode((':'.join(auth)).encode()).decode(),
            'Content-Type': 'application/json',
        },
    )
    try:
        with urlopen(request, timeout=30) as response:
            result = json.load(response)
        if result.get('error'):
            raise NotReady('Bitcoin read-only RPC check is not ready.')
        return result['result']
    except NotReady:
        raise
    except Exception:
        raise NotReady(
            'Bitcoin RPC is unreachable or cookie authentication failed; '
            'confirm Bitcoin 29.5:2 is running archival on RPC 8332. Do not share credentials.'
        ) from None


def validate_results(chain, indexes, notifications):
    if chain.get('chain') != 'main':
        raise NotReady('Bitcoin must be on mainnet.')
    # pruned must be explicitly false — proxy-on-pruned still answers JSON-RPC on 8332.
    if chain.get('pruned') is not False:
        raise NotReady(
            'Bitcoin is pruned or prune status is unclear. STOP: archival conversion may '
            'require a full resync. Decide with the owner before changing Pruning. '
            'This package does not change Bitcoin settings.'
        )
    if chain.get('initialblockdownload') is not False:
        raise NotReady(
            'Waiting for Bitcoin initial sync to finish. No reindex or resync has been requested.'
        )
    txindex = indexes.get('txindex')
    if not isinstance(txindex, dict) or txindex.get('synced') is not True:
        raise NotReady(
            'Bitcoin Transaction Index is absent or still building. Review with the owner '
            'before changing indexing; no reindex has been requested.'
        )
    by_type = {n['type']: n['address'] for n in notifications}
    if not REQUIRED.issubset(by_type):
        raise NotReady(
            'Bitcoin ZeroMQ requires rawblock, rawtx, hashtx and sequence notifications.'
        )
    if len({by_type[k] for k in ('pubrawtx', 'pubhashtx', 'pubsequence')}) != 1:
        raise NotReady(
            'Bitcoin rawtx, hashtx and sequence must share one ZeroMQ endpoint.'
        )
    ports = []
    for key, expected in (('pubrawblock', 28332), ('pubsequence', 28333)):
        address = by_type[key]
        if not address.startswith('tcp://') or address.rsplit(':', 1)[-1] != str(expected):
            raise NotReady(
                'Bitcoin ZeroMQ endpoints must use ports 28332 and 28333 (29.5:2 layout).'
            )
        ports.append(expected)
    return ports


def validate_history(host, port, auth):
    """Prove an old mainnet block is actually readable (not merely prune=false)."""
    try:
        block_hash = rpc(host, port, auth, 'getblockhash', [HISTORY_HEIGHT])
    except NotReady:
        raise NotReady(
            f'Cannot read block hash at height {HISTORY_HEIGHT}. Bitcoin may still be '
            'syncing historical data or is not archival. No resync has been requested.'
        ) from None
    if not isinstance(block_hash, str) or len(block_hash) != 64:
        raise NotReady('Bitcoin returned an invalid historical block hash.')
    try:
        raw = rpc(host, port, auth, 'getblock', [block_hash, 0])
    except NotReady:
        raise NotReady(
            f'Cannot read raw block {HISTORY_HEIGHT}. A pruned node or RPC proxy without '
            'history would fail here. Do not change pruning without accepting a possible full resync.'
        ) from None
    if not isinstance(raw, str) or len(raw) < 160:
        raise NotReady('Bitcoin historical block payload was empty or too short.')


def preflight(host, port, auth):
    chain = rpc(host, port, auth, 'getblockchaininfo')
    indexes = rpc(host, port, auth, 'getindexinfo')
    notifications = rpc(host, port, auth, 'getzmqnotifications')
    ports = validate_results(chain, indexes, notifications)
    validate_history(host, port, auth)
    try:
        for zmq_port in ports:
            with socket.create_connection((host, zmq_port), timeout=5):
                pass
    except OSError:
        raise NotReady(
            'Bitcoin ZeroMQ ports are not reachable over the local service network.'
        ) from None


def write_status(path, ready, message):
    # Only fixed public status messages; never include exceptions or RPC payloads.
    temp = Path(str(path) + '.tmp')
    temp.write_text(
        json.dumps(
            {
                'ready': ready,
                'message': message,
                'checkedAt': int(time.time() * 1000),
            }
        )
    )
    temp.replace(path)


def config_text(host, port):
    if not re.fullmatch(r'[A-Za-z0-9.:-]+', host) or not str(port).isdigit():
        raise NotReady('Invalid local Bitcoin endpoint.')
    # Cookie path only — no password material in the config file contents beyond the path.
    return '[Default]\n' + '\n'.join(
        f'{k} = {v}'
        for k, v in {
            'backend-connect': host,
            'backend-port': port,
            'backend-cookie-file': str(COOKIE_PATH),
            'data-dir': '/data',
            'cache-dir': '/data/cache',
            'api-host': '0.0.0.0',
            'api-port': 4000,
            'rpc-host': '127.0.0.1',
            'no-telemetry': 1,
            # IMPORTANT: do NOT set no-log-files. Upstream initialise_log_config only
            # assigns config.FETCHER_LOG when config.LOG is set; with no-log-files,
            # RSFetcher init/stop raises AttributeError: FETCHER_LOG and masks the
            # real startup failure (exact owner crash). Keep log files on the data volume.
            'log-file': '/data/server.log',
            'api-log-file': '/data/server.access.log',
            # Never implicitly replace an existing Counterparty database with a snapshot.
            'catch-up': 'normal',
        }.items()
    ) + '\n'


def redact(line, auth):
    secrets = {auth[1], quote(auth[1], safe=''), quote_plus(auth[1])}
    # Also redact full cookie line shapes if they appear.
    secrets.add(f'{auth[0]}:{auth[1]}')
    for value in sorted(secrets, key=len, reverse=True):
        if value:
            line = line.replace(value, '[REDACTED]')
    return line


def main():
    host, port, action = sys.argv[1:]
    if action not in ('start', 'bootstrap', 'check'):
        raise SystemExit('Unsupported operation')
    status = Path('/data/bitcoin-readiness.json')
    auth = None
    while True:
        try:
            auth = credentials()
            preflight(host, port, auth)
            write_status(
                status,
                True,
                'Bitcoin archival, index, history, sync and ZeroMQ checks passed.',
            )
            break
        except (NotReady, OSError, ValueError, KeyError, TypeError) as error:
            message = (
                str(error)
                if isinstance(error, NotReady)
                else (
                    'Bitcoin cookie or readiness unavailable. Confirm Bitcoin 29.5:2 archival '
                    '(prune=false), completed Transaction Index, sync, readable history, and ZeroMQ. '
                    'Do not share credentials or change pruning/indexing without reviewing resync consequences.'
                )
            )
            write_status(status, False, message)
            print(message, flush=True)
            if action == 'check':
                return 1
            time.sleep(30)
    if action == 'check':
        return 0
    with tempfile.TemporaryDirectory(prefix='counterparty-modern-') as tmp:
        config = Path(tmp) / 'server.conf'
        fd = os.open(config, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w') as stream:
            stream.write(config_text(host, port))
        command = ['/entrypoint.sh', '--config-file', str(config), action]
        if action == 'bootstrap':
            command.append('--no-confirm')
        process = subprocess.Popen(
            command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True
        )
        signal.signal(
            signal.SIGTERM,
            lambda *_: process.terminate() if process.poll() is None else None,
        )
        signal.signal(
            signal.SIGINT,
            lambda *_: process.terminate() if process.poll() is None else None,
        )
        stopped = threading.Event()

        def monitor():
            while not stopped.wait(30):
                try:
                    if credentials() != auth:
                        raise NotReady('RPC cookie changed')
                    preflight(host, port, auth)
                    write_status(status, True, 'Bitcoin checks passed.')
                except Exception:
                    write_status(
                        status,
                        False,
                        'Bitcoin readiness changed; restart Counterparty after reviewing '
                        'Bitcoin settings. No Bitcoin settings were changed.',
                    )
                    process.terminate()
                    return

        thread = threading.Thread(target=monitor, daemon=True)
        thread.start()
        try:
            for line in process.stdout:
                print(redact(line, auth), end='', flush=True)
            result = process.wait()
            if action == 'bootstrap' and result == 0:
                Path('/data/bootstrap.request').unlink(missing_ok=True)
            return result
        finally:
            stopped.set()
            thread.join(timeout=50)
            if process.poll() is None:
                process.terminate()
                process.wait(timeout=30)


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception:
        print(
            'Counterparty modern Bitcoin 29.5:2 integration stopped safely. '
            'Review service health; no Bitcoin settings were changed.',
            flush=True,
        )
        sys.exit(1)
