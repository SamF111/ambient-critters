"""Build and validate a private Foundry ZIP; nothing is uploaded or published."""
import argparse
import hashlib
import json
import re
import subprocess
import sys
import uuid
import zipfile
from pathlib import Path, PurePosixPath, PureWindowsPath

ROOT = Path(__file__).resolve().parents[1]
DIRECTORIES = ("scripts", "data", "templates", "assets", "docs")
ROOT_FILES = ("module.json", "README.md", "THIRD_PARTY_LICENSES.md", "PATCH_NOTES.md")
LICENSE_FILES = ("LICENSE", "LICENSE.md", "LICENSE.txt")
EXTENSIONS = {".js", ".json", ".hbs", ".md", ".txt", ".webp", ".png", ".webm", ".mp4"}
TEXT_EXTENSIONS = {".js", ".json", ".hbs", ".md", ".txt"}
PATH_HEADER_COMMENTS = {".js": (b"// ", b""), ".hbs": (b"{{!-- ", b" --}}"), ".md": (b"<!-- ", b" -->")}
RELEASE_PATHS = (*ROOT_FILES, *LICENSE_FILES, *DIRECTORIES)
MEDIA_NOTICE = re.compile(r"^<!-- release-media: (cleared|unconfirmed) (assets/readme/.+) -->$", re.MULTILINE)


def git_output(*args):
    return subprocess.check_output(["git", *args], cwd=ROOT, encoding="utf-8")


def tracked_release_files():
    names = sorted(filter(None, git_output("ls-files", "-z", "--cached", "--", *RELEASE_PATHS).split("\0")))
    if len({name.casefold() for name in names}) != len(names):
        raise ValueError("Case-insensitive duplicate or unmerged package paths")
    if missing := set(ROOT_FILES).difference(names):
        raise ValueError(f"Required release files must be tracked: {', '.join(sorted(missing))}")

    paths = set()
    for name in names:
        relative = Path(name)
        source = ROOT / relative
        if not source.resolve().is_relative_to(ROOT) or not source.is_file():
            raise ValueError(f"Invalid release input: {name}")
        if source.suffix.lower() not in EXTENSIONS and name not in LICENSE_FILES:
            raise ValueError(f"Unreviewed release file type: {name}")
        paths.update(ROOT / part for part in (relative, *relative.parents) if part != Path("."))
    for source in sorted(paths):
        if source.is_symlink() or source.is_junction():
            raise ValueError(f"Release inputs must not contain links: {source.relative_to(ROOT)}")
    return names


def media_blockers(names, notices):
    approvals = {}
    for status, name in MEDIA_NOTICE.findall(notices):
        if name in approvals:
            raise ValueError(f"Duplicate release-media notice: {name}")
        approvals[name] = status
    return [f"Gallery media lacks confirmed publication permission: {name}" for name in names
            if name.startswith("assets/readme/") and approvals.get(name) != "cleared"]


def read_release_content(name):
    source = ROOT / name
    content = source.read_bytes()
    if source.suffix.lower() in TEXT_EXTENSIONS or name in LICENSE_FILES:
        content = content.replace(b"\r\n", b"\n")
    delimiters = PATH_HEADER_COMMENTS.get(source.suffix.lower())
    if delimiters is None:
        return content
    prefix, suffix = delimiters
    header, newline, body = content.partition(b"\n")
    if not header.startswith(prefix) or not header.endswith(source.name.encode("utf-8") + suffix):
        return content
    location = header.removeprefix(prefix).removesuffix(suffix).decode("utf-8")
    header_paths = PureWindowsPath(location), PurePosixPath(location)
    if any(path.is_absolute() and path.name == source.name for path in header_paths):
        return prefix + name.encode("utf-8") + suffix + newline + body
    return content


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--publish-check", action="store_true",
                        help="Require committed package inputs, public URL fields, and cleared gallery media")
    parser.add_argument("--release-repository", metavar="OWNER/REPO",
                        help="Stage GitHub release URLs in the packaged manifest without editing module.json")
    args = parser.parse_args()
    source_commit = git_output("rev-parse", "HEAD").strip()
    names = tracked_release_files()
    changed = sorted(filter(None, git_output("diff", "--name-only", "--no-renames", "-z", source_commit, "--",
                                            *RELEASE_PATHS).split("\0")))
    manifest = json.loads((ROOT / "module.json").read_text(encoding="utf-8"))
    if manifest["id"] != "ambient-critters" or not re.fullmatch(r"\d+\.\d+\.\d+", manifest["version"]):
        raise ValueError("Unexpected module identity or version")
    archive_name = f"{manifest['id']}.zip"
    overrides = {}
    if args.release_repository:
        if not re.fullmatch(r"[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?/[A-Za-z0-9_.-]+", args.release_repository):
            raise ValueError("Release repository must be a GitHub OWNER/REPO name")
        homepage = f"https://github.com/{args.release_repository}"
        manifest.update(url=homepage, manifest=f"{homepage}/releases/latest/download/module.json",
                        download=f"{homepage}/releases/download/v{manifest['version']}/{archive_name}")
        overrides["module.json"] = (json.dumps(manifest, indent=2) + "\n").encode("utf-8")
    destination = ROOT / "reports" / "release-package" / uuid.uuid4().hex[:12]
    destination.mkdir(parents=True)
    archive = destination / archive_name
    inventory = []
    with zipfile.ZipFile(archive, "x") as package:
        for name in names:
            content = overrides[name] if name in overrides else read_release_content(name)
            entry = zipfile.ZipInfo(f"ambient-critters/{name}", date_time=(1980, 1, 1, 0, 0, 0))
            entry.external_attr = 0o100644 << 16
            entry.compress_type = zipfile.ZIP_STORED if Path(name).suffix in {".webp", ".png", ".webm", ".mp4"} else zipfile.ZIP_DEFLATED
            package.writestr(entry, content)
            inventory.append({"path": name, "bytes": len(content), "sha256": hashlib.sha256(content).hexdigest()})
    installation = destination / "clean-install" / "modules"
    installation.mkdir(parents=True)
    with zipfile.ZipFile(archive) as package:
        if package.testzip() is not None:
            raise ValueError("ZIP CRC verification failed")
        for entry in package.infolist():
            target = (installation / entry.filename).resolve()
            if not target.is_relative_to(installation.resolve()):
                raise ValueError("ZIP extraction path escaped the installation directory")
        package.extractall(installation)
    staged = installation / "ambient-critters"
    for record in inventory:
        if hashlib.sha256((staged / record["path"]).read_bytes()).hexdigest() != record["sha256"]:
            raise ValueError(f"Extracted bytes differ: {record['path']}")
    # This is the exact companion manifest to upload alongside the ZIP after release approval.
    (destination / "module.json").write_bytes((staged / "module.json").read_bytes())
    (destination / "inventory.json").write_text(json.dumps(inventory, indent=2), encoding="utf-8")
    completed = subprocess.run(["node", "--experimental-vm-modules", str(ROOT / "tools" / "validate-release.mjs"),
                                str(staged), str(destination / "technical-validation.json")], check=False, capture_output=True, text=True)
    (destination / "validator.log").write_text(completed.stdout + completed.stderr, encoding="utf-8")
    if completed.returncode:
        print(completed.stdout + completed.stderr, file=sys.stderr)
        raise RuntimeError(f"Extracted-package validation failed; evidence: {destination}")
    blockers = []
    if changed:
        blockers.append("Packaged source paths have uncommitted changes")
    if not any((staged / name).is_file() for name in LICENSE_FILES):
        blockers.append("Source-code licence has not been selected or included")
    for field in ("url", "manifest", "download"):
        if not isinstance(manifest.get(field), str) or not manifest[field].startswith("https://"):
            blockers.append(f"module.json has no public {field} URL")
    blockers.extend(media_blockers(names, (staged / "THIRD_PARTY_LICENSES.md").read_text(encoding="utf-8")))
    result = {"technicalPass": True, "publicationMetadataPass": not blockers, "moduleVersion": manifest["version"],
              "releaseRepository": args.release_repository, "published": False, "publicUrlsVerified": False,
              "sourceCommit": source_commit, "uncommittedReleasePaths": changed,
              "stagedUrls": {field: manifest.get(field) for field in ("url", "manifest", "download")},
              "files": len(inventory), "archive": str(archive), "archiveBytes": archive.stat().st_size,
              "archiveSha256": hashlib.sha256(archive.read_bytes()).hexdigest(), "blockers": blockers,
              "limits": ["Public URLs are not contacted by this offline check", "Mock startup is not a fresh installation in licensed Foundry",
                         "Outstanding live/browser release checks must still be completed"]}
    (destination / "result.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))
    return 2 if args.publish_check and blockers else 0


if __name__ == "__main__":
    sys.exit(main())
