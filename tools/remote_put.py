#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""Upload a local file to a remote path over SFTP (password via env DSH_SSH_PASS)."""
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

local, remote = sys.argv[1], sys.argv[2]

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect(HOST, port=PORT, username=USER, password=PASS,
               timeout=25, banner_timeout=30, auth_timeout=30,
               look_for_keys=False, allow_agent=False)
sftp = client.open_sftp()
sftp.put(local, remote)
size = sftp.stat(remote).st_size
sftp.close()
client.close()
print("uploaded %s -> %s (%d bytes)" % (local, remote, size))
