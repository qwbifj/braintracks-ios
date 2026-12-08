#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Execute a local shell script on the remote host over SSH (with retry).

Usage: python remote_run.py <local_script_path>
Password is read from env DSH_SSH_PASS.
"""
import os
import sys
import time

import paramiko

try:
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')
except Exception:
    pass

HOST = os.environ.get("DSH_SSH_HOST", "211.101.233.9")
PORT = int(os.environ.get("DSH_SSH_PORT", "22"))
USER = os.environ.get("DSH_SSH_USER", "root")
PASS = os.environ.get("DSH_SSH_PASS", "")

with open(sys.argv[1], "rb") as fh:
    text = fh.read().decode("utf-8-sig").replace("\r\n", "\n").replace("\r", "\n")


def connect():
    last = None
    for attempt in range(4):
        try:
            c = paramiko.SSHClient()
            c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
            c.connect(
                HOST, port=PORT, username=USER, password=PASS,
                timeout=15, banner_timeout=25, auth_timeout=25,
                look_for_keys=False, allow_agent=False,
            )
            return c
        except Exception as exc:  # noqa: BLE001
            last = exc
            wait = 6 * (attempt + 1)
            sys.stderr.write("[retry %d] %s (wait %ds)\n" % (attempt + 1, exc, wait))
            time.sleep(wait)
    raise last


client = connect()
stdin, stdout, stderr = client.exec_command(text, timeout=300)
out = stdout.read().decode("utf-8", "replace")
err = stderr.read().decode("utf-8", "replace")
rc = stdout.channel.recv_exit_status()
sys.stdout.write(out)
if err.strip():
    sys.stdout.write("\n--- STDERR ---\n" + err)
sys.stdout.write("\n--- EXIT: %d ---\n" % rc)
client.close()
