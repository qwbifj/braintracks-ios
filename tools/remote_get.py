#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Download a remote file over SFTP (password via env DSH_SSH_PASS)."""
import os
import sys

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

remote, local = sys.argv[1], sys.argv[2]

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(HOST, port=PORT, username=USER, password=PASS,
               timeout=25, banner_timeout=30, auth_timeout=30,
               look_for_keys=False, allow_agent=False)
sftp = client.open_sftp()
sftp.get(remote, local)
size = os.path.getsize(local)
sftp.close()
client.close()
print("downloaded %s -> %s (%d bytes)" % (remote, local, size))
