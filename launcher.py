"""ChargeSpot desktop launcher (used to build ChargeSpot.exe).

Double-click the program: it creates the demo database the first time,
starts the ChargeSpot server on this computer and opens it in the browser.
Close this window to stop ChargeSpot.
"""
import os
import socket
import sys
import threading
import time
import webbrowser

from werkzeug.serving import make_server

from chargespot import create_app
from chargespot.db import init_db
from chargespot.seed import seed


def data_dir():
    base = os.environ.get("APPDATA") or os.path.join(os.path.expanduser("~"), ".chargespot")
    path = os.path.join(base, "ChargeSpot")
    os.makedirs(path, exist_ok=True)
    return path


def free_port(preferred=5000):
    for port in [preferred] + list(range(5001, 5050)):
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError("No free port found")


import functools
print = functools.partial(print, flush=True)


def main():
    home = data_dir()
    app = create_app({
        "DATABASE": os.path.join(home, "chargespot.sqlite"),
        "BACKUP_DIR": os.path.join(home, "backups"),
    })
    reset = "--reset" in sys.argv
    if reset or not os.path.exists(app.config["DATABASE"]):
        with app.app_context():
            init_db()
            seed()
        print("Demo database created.")

    port = free_port()
    url = f"http://127.0.0.1:{port}"
    server = make_server("127.0.0.1", port, app, threaded=True)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    print("=" * 60)
    print(" ChargeSpot is running at", url)
    print(" Admin : admin@chargespot.sa  / Admin1234")
    print(" Driver: driver@chargespot.sa / Driver1234")
    print(" Data  :", home)
    print(" Keep this window open. Close it to stop ChargeSpot.")
    print("=" * 60)
    time.sleep(1)
    webbrowser.open(url)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        server.shutdown()


if __name__ == "__main__":
    main()
