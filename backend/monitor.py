import platform
import socket

import psutil

BYTES_IN_GB = 1024 ** 3


def to_gb(num_bytes):
    """Convert bytes to GB, rounded to 1 decimal place."""
    return round(num_bytes / BYTES_IN_GB, 1)


def get_os_release():
    """Python reports Windows 11 as '10', so we check the build number."""
    release = platform.release()

    if platform.system() == "Windows":
        try:
            build = int(platform.version().split(".")[-1])
            if build >= 22000:
                release = "11"
        except ValueError:
            pass

    return release


def get_device_info():
    return {
        "hostname": socket.gethostname(),
        "os": platform.system(),
        "os_release": get_os_release(),
        "os_version": platform.version(),
        "architecture": platform.machine(),
        "processor": platform.processor(),
        "physical_cores": psutil.cpu_count(logical=False),
        "logical_cores": psutil.cpu_count(logical=True),
    }


def get_cpu_info():
    frequency = psutil.cpu_freq()
    return {
        # Measures usage over half a second to get a real reading
        "usage_percent": psutil.cpu_percent(interval=0.5),
        "frequency_mhz": round(frequency.current) if frequency else None,
    }


def get_ram_info():
    memory = psutil.virtual_memory()
    return {
        "total_gb": to_gb(memory.total),
        "used_gb": to_gb(memory.used),
        "available_gb": to_gb(memory.available),
        "usage_percent": memory.percent,
    }


def get_storage_info():
    """Return a list with one entry for every drive (C:, D:, E:, ...)."""
    drives = []

    for partition in psutil.disk_partitions(all=False):
        # Skip CD/DVD drives and drives with no usable file system
        if "cdrom" in partition.opts or partition.fstype == "":
            continue

        try:
            disk = psutil.disk_usage(partition.mountpoint)
        except (PermissionError, OSError):
            # Skip drives that can't be read (for example an empty card reader)
            continue

        drives.append({
            "drive": partition.mountpoint,
            "file_system": partition.fstype,
            "total_gb": to_gb(disk.total),
            "used_gb": to_gb(disk.used),
            "free_gb": to_gb(disk.free),
            "usage_percent": disk.percent,
        })

    return drives