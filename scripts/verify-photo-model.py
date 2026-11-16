"""Repair and verify the locally downloaded SDXL weights using bounded HTTP ranges."""
import concurrent.futures
import hashlib
import threading
import time
import urllib.request
from pathlib import Path

URL = "https://huggingface.co/RunDiffusion/Juggernaut-XL-v9/resolve/main/Juggernaut-XL_v9_RunDiffusionPhoto_v2.safetensors"
DEST = Path(r"C:\AI\ComfyUI\models\checkpoints\juggernautXL_v9.safetensors")
SIZE = 7105348188
SHA = "c9e3e68f89b8e38689e1097d4be4573cf308de4e3fd044c64ca697bdb4aa8bca"
BLOCK = 32 * 1024 * 1024
lock = threading.Lock()
done = 0

def block(start):
    global done
    end = min(start + BLOCK, SIZE) - 1
    for attempt in range(4):
        try:
            request = urllib.request.Request(URL, headers={"Range": f"bytes={start}-{end}"})
            with urllib.request.urlopen(request, timeout=120) as response:
                if response.status != 206 or response.headers.get("Content-Range") != f"bytes {start}-{end}/{SIZE}":
                    raise RuntimeError("Server did not honor the requested range")
                data = response.read()
            if len(data) != end - start + 1:
                raise RuntimeError("Incomplete range")
            with DEST.open("r+b") as target:
                target.seek(start)
                if target.read(len(data)) != data:
                    target.seek(start)
                    target.write(data)
                    print(f"Repaired range at {start}", flush=True)
            with lock:
                done += 1
                if done % 20 == 0:
                    print(f"Verified {done} / {(SIZE + BLOCK - 1) // BLOCK} ranges", flush=True)
            return
        except Exception:
            if attempt == 3:
                raise
            time.sleep(attempt + 1)

if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(block, range(0, SIZE, BLOCK)))
    with DEST.open("r+b") as target:
        target.truncate(SIZE)
    digest = hashlib.file_digest(DEST.open("rb"), "sha256").hexdigest()
    if digest != SHA:
        raise RuntimeError(f"Model SHA256 mismatch: {digest}")
    print("Model SHA256 verified", flush=True)
