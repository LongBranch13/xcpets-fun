"""Read-only Legacy Bitcoin integration. Never runs a mutating Bitcoin RPC.
Credentials remain inside the service; mounted Bitcoin files are never modified.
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
import yaml
from urllib.parse import quote, quote_plus
from urllib.request import Request, urlopen

REQUIRED = {'pubrawtx', 'pubhashtx', 'pubsequence', 'pubrawblock'}
READ_METHODS = {'getblockchaininfo', 'getindexinfo', 'getzmqnotifications'}

class NotReady(Exception):
    pass

def credentials(path):
    values = yaml.safe_load(Path(path).read_text())['rpc']
    user, password = values.get('username', ''), values.get('password', '')
    # Legacy's schema allows only these characters. Reject config injection rather than guessing.
    if not re.fullmatch(r'[A-Za-z0-9_]+', user) or not re.fullmatch(r'[A-Za-z0-9_]+', password):
        raise NotReady('Bitcoin RPC credentials are unavailable in its read-only configuration. No credentials should be shared in chat.')
    return user, password

def rpc(host, port, auth, method):
    if method not in READ_METHODS:
        raise ValueError('Read-only RPC method required')
    request = Request(f'http://{host}:{port}/', data=json.dumps({'jsonrpc': '1.0', 'id': 'readiness', 'method': method, 'params': []}).encode(), headers={'Authorization': 'Basic ' + base64.b64encode((':'.join(auth)).encode()).decode(), 'Content-Type': 'application/json'})
    try:
        with urlopen(request, timeout=15) as response:
            result = json.load(response)
        if result.get('error'):
            raise NotReady('Bitcoin read-only RPC check is not ready.')
        return result['result']
    except NotReady:
        raise
    except Exception:
        raise NotReady('Bitcoin RPC is unreachable or authentication failed; review Bitcoin RPC Enable. Do not share credentials.') from None

def validate_results(chain, indexes, notifications):
    if chain.get('chain') != 'main':
        raise NotReady('Bitcoin must be on mainnet.')
    if chain.get('pruned') is not False:
        raise NotReady('Bitcoin is pruned. STOP: archival conversion may require a full resync. Decide with the owner before changing Pruning.')
    if chain.get('initialblockdownload') is not False:
        raise NotReady('Waiting for Bitcoin initial sync to finish. No reindex or resync has been requested.')
    if indexes.get('txindex', {}).get('synced') is not True:
        raise NotReady('Bitcoin Transaction Index is absent or still building. Review with the owner before changing indexing; no reindex has been requested.')
    by_type = {n['type']: n['address'] for n in notifications}
    if not REQUIRED.issubset(by_type):
        raise NotReady('Bitcoin ZeroMQ requires rawblock, rawtx, hashtx and sequence notifications.')
    if len({by_type[k] for k in ('pubrawtx', 'pubhashtx', 'pubsequence')}) != 1:
        raise NotReady('Bitcoin rawtx, hashtx and sequence must share one ZeroMQ endpoint.')
    ports = []
    for key, expected in (('pubrawblock', 28332), ('pubsequence', 28333)):
        address = by_type[key]
        if not address.startswith('tcp://') or address.rsplit(':', 1)[-1] != str(expected):
            raise NotReady('Bitcoin Legacy ZeroMQ endpoints must use ports 28332 and 28333.')
        ports.append(expected)
    return ports

def preflight(host, port, auth):
    ports = validate_results(rpc(host, port, auth, 'getblockchaininfo'), rpc(host, port, auth, 'getindexinfo'), rpc(host, port, auth, 'getzmqnotifications'))
    try:
        for zmq_port in ports:
            with socket.create_connection((host, zmq_port), timeout=5):
                pass
    except OSError:
        raise NotReady('Bitcoin ZeroMQ ports are not reachable over the local service network.') from None

def write_status(path, ready, message):
    # Only fixed public status messages; never include exceptions or RPC payloads.
    temp = Path(str(path) + '.tmp')
    temp.write_text(json.dumps({'ready': ready, 'message': message, 'checkedAt': int(time.time() * 1000)}))
    temp.replace(path)

def config_text(host, port, auth):
    if not re.fullmatch(r'[A-Za-z0-9.:-]+', host) or not str(port).isdigit():
        raise NotReady('Invalid local Bitcoin endpoint.')
    return '[Default]\n' + '\n'.join(f'{k} = {v}' for k, v in {
        'backend-connect': host, 'backend-port': port,
        'backend-user': auth[0], 'backend-password': auth[1],
        'backend-cookie-file': '/nonexistent-legacy-cookie',
        'data-dir': '/data', 'cache-dir': '/data/cache',
        'api-host': '0.0.0.0', 'api-port': 4000, 'rpc-host': '127.0.0.1',
        'no-telemetry': 1, 'no-log-files': 1,
        # Never implicitly replace an existing Counterparty database with a snapshot.
        'catch-up': 'normal',
    }.items()) + '\n'

def redact(line, auth):
    for value in sorted({auth[1], quote(auth[1], safe=''), quote_plus(auth[1])}, key=len, reverse=True):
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
            auth = credentials('/mnt/bitcoind-config/config.yaml')
            preflight(host, port, auth)
            write_status(status, True, 'Bitcoin archival, index, sync and ZeroMQ checks passed.')
            break
        except (NotReady, OSError, ValueError, KeyError, TypeError, yaml.YAMLError) as error:
            # Do not stringify unknown exceptions: they may contain credentials.
            message = str(error) if isinstance(error, NotReady) else 'Bitcoin config unavailable. Check RPC Enable, archival mode, completed Transaction Index, sync and ZeroMQ. Do not share credentials or change pruning/indexing without reviewing resync consequences.'
            write_status(status, False, message)
            print(message, flush=True)
            if action == 'check':
                return 1
            time.sleep(30)
    if action == 'check':
        return 0
    # Private ephemeral config; no credential in process argv, env, health output or backup.
    with tempfile.TemporaryDirectory(prefix='counterparty-legacy-') as tmp:
        config = Path(tmp) / 'server.conf'
        fd = os.open(config, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w') as stream:
            stream.write(config_text(host, port, auth))
        command = ['/entrypoint.sh', '--config-file', str(config), action]
        if action == 'bootstrap':
            command.append('--no-confirm')
        process = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        signal.signal(signal.SIGTERM, lambda *_: process.terminate() if process.poll() is None else None)
        signal.signal(signal.SIGINT, lambda *_: process.terminate() if process.poll() is None else None)
        stopped = threading.Event()
        def monitor():
            while not stopped.wait(30):
                try:
                    if credentials('/mnt/bitcoind-config/config.yaml') != auth:
                        raise NotReady('RPC credentials changed')
                    preflight(host, port, auth)
                    write_status(status, True, 'Bitcoin checks passed.')
                except Exception:
                    write_status(status, False, 'Bitcoin readiness changed; restart Counterparty after reviewing Bitcoin settings. No Bitcoin settings were changed.')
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
        print('Counterparty Legacy integration stopped safely. Review service health; no Bitcoin settings were changed.', flush=True)
        sys.exit(1)
