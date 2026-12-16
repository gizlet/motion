"""Build and check Motion's launchable Gizlet packages. Requires Python 3.11+."""

import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import tomllib
import zipfile

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SPEC = tomllib.loads((ROOT / "gizlet.toml").read_text(encoding="utf-8"))
PACKAGES = {item["target"]: item for item in SPEC["packages"]}
HANDHELD = "aarch64-unknown-linux-gnu"
WEB = "wasm32-unknown-emscripten"
WINDOWS = "x86_64-pc-windows-msvc"


def require(ok, message):
    if not ok:
        sys.exit(message)


def manifest_for(target):
    fields = ("id", "name", "names", "version", "description", "descriptions", "runtime", "color")
    return {"schema": 1, **{k: SPEC[k] for k in fields}, **PACKAGES[target], "icon": "icon.png"}


def package_path(manifest):
    return DIST / "{id}-{version}-{target}-{tier}.gzl".format(**manifest)


def check_entry(target, data):
    if target == WEB:
        ok = b"<html" in data[:1024].lower()
    elif target == HANDHELD:
        ok = data[:6] == b"\x7fELF\x02\x01" and data[18:20] == b"\xb7\x00"
    elif target == WINDOWS:
        offset = int.from_bytes(data[60:64], "little")
        ok = data[:2] == b"MZ" and data[offset:offset + 6] == b"PE\0\0d\x86"
    else:
        cpu = 0x0100000C if target.startswith("aarch64-") else 0x01000007
        ok = data[:8] == struct.pack("<II", 0xFEEDFACF, cpu)
    require(ok, f"Unexpected entry format or architecture for {target}")


def check_archive(path, manifest):
    with zipfile.ZipFile(path) as z:
        names = sorted(z.namelist())
        require(len(names) == len(set(names)), f"Duplicate path in {path}")
        require(json.loads(z.read("manifest.json")) == manifest, f"Manifest mismatch in {path}")
        check_entry(manifest["target"], z.read(manifest["entry"]))
        expected = "".join(
            f"{hashlib.sha256(z.read(n)).hexdigest()}  {n}\n" for n in names if n != "CHECKSUMS"
        )
        require(z.read("CHECKSUMS") == expected.encode(), f"Checksum mismatch in {path}")


def validate_host(target):
    require(target in PACKAGES, f"Target {target} is not listed in gizlet.toml")
    if target == HANDHELD:
        lib = Path(os.environ.get("GIZLET_RAYLIB_LIB", "")) / "libraylib.so"
        require("GIZLET_RAYLIB_LIB" in os.environ and lib.is_file(),
                "Set GIZLET_RAYLIB_LIB to the Runtime 1 directory containing libraylib.so")
        check_entry(target, lib.read_bytes()[:64])
        require(shutil.which("zig"), "Install Zig for the Gizlet OS linker")
    elif target == WINDOWS:
        cross = (os.getenv("CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER")
                 and os.getenv("CMAKE_TOOLCHAIN_FILE_x86_64_pc_windows_msvc"))
        require(sys.platform == "win32" or cross,
                "Use Windows with Visual Studio C++ and LLVM, or configure an MSVC cross toolchain")
    elif target.endswith("apple-darwin"):
        require(sys.platform == "darwin", "Use macOS and the Xcode command line tools for this package")


def build_native(target, entry):
    env = os.environ.copy()
    target_dir = Path(env.get("CARGO_TARGET_DIR", ROOT / "gallery/target")).resolve()
    cmd = ["cargo", "build", "--release", "--locked", "--target", target,
           "--target-dir", target_dir, "--manifest-path", "gallery/Cargo.toml"]
    if target == WINDOWS:
        toolchain_key = "CMAKE_TOOLCHAIN_FILE_x86_64_pc_windows_msvc"
        if toolchain_key in env:
            env["MOTION_BASE_TOOLCHAIN"] = env[toolchain_key]
        env[toolchain_key] = str(ROOT / "scripts/msvc-static-crt.cmake")
    # Keep machine-specific paths out of Rust panic sites and debug strings.
    # Preserve caller-supplied flags (including cross-linker options) and use
    # Cargo's encoded form so that directories containing spaces stay intact.
    key = "CARGO_TARGET_" + target.upper().replace("-", "_") + "_RUSTFLAGS"
    flags = env.get("CARGO_ENCODED_RUSTFLAGS")
    args = flags.split("\x1f") if flags else env.get("RUSTFLAGS", env.get(key, "")).split()
    if target == WINDOWS:
        args.append("-Ctarget-feature=+crt-static")
    for path, replacement in [(Path.home(), "/build"), (ROOT, "/motion"), (target_dir, "/target")]:
        args.append(f"--remap-path-prefix={path.resolve()}={replacement}")
    env["CARGO_ENCODED_RUSTFLAGS"] = "\x1f".join(args)
    if target == HANDHELD:
        env["GIZLET_RAYLIB_LIB"] = str(Path(env["GIZLET_RAYLIB_LIB"]).resolve())
        zig = subprocess.check_output(["zig", "env"], text=True)
        lib = re.search(r'\blib_dir"?\s*[:=]\s*"([^"]+)"', zig)
        require(lib, "Missing lib_dir in zig env")
        headers = Path(lib[1]) / "libc/include"
        require((headers / "generic-glibc").is_dir(), f"Missing Zig C headers under {headers}")
        linker = str(ROOT / "scripts/zig-cc")
        env["CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_LINKER"] = linker
        env["CC_aarch64_unknown_linux_gnu"] = linker
        env["BINDGEN_EXTRA_CLANG_ARGS_aarch64_unknown_linux_gnu"] = " ".join(
            f'-isystem "{headers / folder}"' for folder in ("aarch64-linux-gnu", "generic-glibc", "any-linux-any")
        )
        cmd.extend(["--features", "gizlet-os"])
    subprocess.run(cmd, env=env, check=True)
    return target_dir / target / "release" / Path(entry).name


def assemble(target):
    manifest = manifest_for(target)
    files = {"icon.png": ROOT / SPEC["icon"], "licenses/Motion.txt": ROOT / "LICENSE"}
    if target == WEB:
        subprocess.run(["node", "tools/build-gallery.js", "--gizlet"], check=True)
        web = DIST / "web"
        # Package only the current build outputs. The user may have other
        # local reference material in a development build directory.
        for name in ("index.html", "controls.js", "gallery.js", "gallery.css"):
            path = web / name
            require(path.is_file() and not path.is_symlink(), f"Expected a regular file at {path}")
            files[name] = path
        files["licenses/three.txt"] = ROOT / "notices/three.txt"
        files["licenses/device-input.txt"] = ROOT / "notices/device-input.txt"
    else:
        files[manifest["entry"]] = build_native(target, manifest["entry"])
        files["licenses/raylib.txt"] = ROOT / "notices/raylib.txt"
        for path in (ROOT / "gallery/notices").glob("*.txt"):
            files["licenses/" + path.name] = path
    require(manifest["entry"] in files, f"Missing entry {manifest['entry']}")
    output = package_path(manifest)
    with tempfile.TemporaryDirectory(dir=DIST) as stage:
        archive = Path(stage) / output.name
        with zipfile.ZipFile(archive, "w", compression=zipfile.ZIP_DEFLATED, allowZip64=False) as z:
            payload = {name: path.read_bytes() for name, path in files.items()}
            payload["manifest.json"] = (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode()
            checksums = []
            for name, data in sorted(payload.items()):
                member = zipfile.ZipInfo(name)
                member.create_system = 3
                native = target != WEB and name == manifest["entry"]
                member.external_attr = (0o100755 if native else 0o100644) << 16
                z.writestr(member, data, compress_type=zipfile.ZIP_DEFLATED)
                checksums.append(f"{hashlib.sha256(data).hexdigest()}  {name}\n")
            z.writestr(zipfile.ZipInfo("CHECKSUMS"), "".join(checksums).encode())
        check_archive(archive, manifest)
        archive.replace(output)
    print(f"Built and checked {output}")


def main(action, *targets):
    os.chdir(ROOT)
    require(action in ("check", "package"), "Use ./scripts/dev.sh package or check")
    if action == "check":
        targets = targets or [t for t in PACKAGES if package_path(manifest_for(t)).exists()]
        require(targets, "No packages for this version. Run ./scripts/dev.sh package TARGET first.")
        for target in targets:
            require(target in PACKAGES, f"Unknown target {target}")
            manifest = manifest_for(target)
            archive = package_path(manifest)
            require(archive.exists(), f"Missing {archive}")
            check_archive(archive, manifest)
            print(f"Verified {archive.name}")
    else:
        targets = targets or (HANDHELD,)
        for target in targets:
            validate_host(target)
        DIST.mkdir(exist_ok=True)
        for target in targets:
            assemble(target)


if __name__ == "__main__":
    main(*sys.argv[1:])
