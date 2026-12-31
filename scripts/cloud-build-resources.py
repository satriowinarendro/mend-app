#!/usr/bin/env python3
"""Report available build resources and select a conservative memory profile."""

from pathlib import Path
import shutil
import sys


GIB = 1024 ** 3


def available_memory():
    """Return the smaller of Linux's available memory and a visible cgroup limit."""
    candidates = []
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemAvailable:"):
                candidates.append(int(line.split()[1]) * 1024)
                break
    except (OSError, ValueError, IndexError):
        pass
    for limit_path, usage_path in (
        ("/sys/fs/cgroup/memory.max", "/sys/fs/cgroup/memory.current"),
        ("/sys/fs/cgroup/memory/memory.limit_in_bytes", "/sys/fs/cgroup/memory/memory.usage_in_bytes"),
    ):
        try:
            limit = int(Path(limit_path).read_text().strip())
            usage = int(Path(usage_path).read_text().strip())
            candidates.append(max(0, limit - usage))
        except (OSError, ValueError):
            pass
    return min(candidates) if candidates else None


def existing_parent(path):
    path = Path(path).absolute()
    while not path.exists() and path != path.parent:
        path = path.parent
    return path


def resource_profile(destinations, memory):
    for label, destination in destinations:
        try:
            free = shutil.disk_usage(existing_parent(destination)).free
            print(f"{label} space available: {free / GIB:.2f} GiB ({destination})", file=sys.stderr)
            if label in ("Work", "Gradle cache") and free < 5 * GIB:
                print(
                    f"Warning: {label} has less than 5 GiB free. Use a disk-backed location "
                    "with room for Android build outputs and growing caches.",
                    file=sys.stderr,
                )
        except OSError:
            print(f"Warning: could not determine {label} space for {destination}.", file=sys.stderr)
    if memory is None:
        print("Available memory could not be determined. Using standard defaults.", file=sys.stderr)
        return "standard"
    print(f"Available memory estimate: {memory / GIB:.2f} GiB", file=sys.stderr)
    if memory < 4 * GIB:
        print(
            "Using conservative build defaults. Free memory or override the documented "
            "worker and JVM settings if needed.",
            file=sys.stderr,
        )
        return "conservative"
    return "standard"


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit("Usage: cloud-build-resources.py <work> <Gradle cache> <artifacts>")
    print(resource_profile(zip(("Work", "Gradle cache", "Artifact"), sys.argv[1:]), available_memory()))
