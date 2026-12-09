"""Check ELF PT_LOAD alignment and 64-bit coverage inside an AAB (not APK ZIP alignment)."""
import sys, zipfile, struct
with zipfile.ZipFile(sys.argv[1]) as archive:
    libs = [name for name in archive.namelist() if '/lib/' in name and name.endswith('.so')]
    for name in libs:
        blob = archive.read(name)
        if blob[:4] != b'\x7fELF':
            raise SystemExit('Invalid native library')
        bits, encoding = blob[4], blob[5]
        endian = '<' if encoding == 1 else '>'
        if bits == 2:
            offset = struct.unpack_from(endian+'Q', blob, 32)[0]
            size, count = struct.unpack_from(endian+'HH', blob, 54)
        elif bits == 1:
            offset = struct.unpack_from(endian+'I', blob, 28)[0]
            size, count = struct.unpack_from(endian+'HH', blob, 42)
        else:
            raise SystemExit('Invalid ELF class')
        for index in range(count):
            pos = offset + index * size
            kind = struct.unpack_from(endian+'I', blob, pos)[0]
            alignment = struct.unpack_from(endian+('Q' if bits == 2 else 'I'), blob, pos+(48 if bits == 2 else 28))[0]
            if kind == 1 and alignment < 16384:
                raise SystemExit('Native library lacks 16 KB ELF alignment: '+name)
        if '/armeabi-v7a/' in name and name.replace('/armeabi-v7a/', '/arm64-v8a/') not in libs:
            raise SystemExit('Missing ARM64 native library')
        if '/x86/' in name and name.replace('/x86/', '/x86_64/') not in libs:
            raise SystemExit('Missing x86_64 native library')
    print('No native .so libraries' if not libs else '64-bit coverage and 16 KB ELF alignment checked; APK ZIP alignment/device test still required')
