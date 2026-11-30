import ctypes, struct, os

def get_pe_imports(path):
    with open(path, "rb") as f:
        data = f.read()
    e_lfanew = struct.unpack_from("<I", data, 0x3C)[0]
    assert data[e_lfanew:e_lfanew+4] == b"PE\x00\x00"
    num_sec = struct.unpack_from("<H", data, e_lfanew + 6)[0]
    opt_size = struct.unpack_from("<H", data, e_lfanew + 20)[0]
    opt_off = e_lfanew + 24
    magic = struct.unpack_from("<H", data, opt_off)[0]
    dd_off = opt_off + (112 if magic == 0x20B else 96)
    imp_rva, imp_size = struct.unpack_from("<II", data, dd_off + 8)
    sec_off = opt_off + opt_size
    secs = []
    for i in range(num_sec):
        s = sec_off + i * 40
        vsize, vrva, rsize, roff = struct.unpack_from("<IIII", data, s + 8)
        secs.append((vrva, max(vsize, rsize), roff))
    def rva_to_off(rva):
        for vrva, sz, roff in secs:
            if vrva <= rva < vrva + sz:
                return roff + (rva - vrva)
        return None
    dlls = []
    off = rva_to_off(imp_rva)
    while off is not None:
        orig_first, ts, fwd, name_rva, first = struct.unpack_from("<IIIII", data, off)
        if name_rva == 0:
            break
        noff = rva_to_off(name_rva)
        end = data.index(b"\x00", noff)
        dlls.append(data[noff:end].decode("ascii", errors="replace"))
        off += 20
    return dlls

ff = r"D:\creator\ffmpeg\ffmpeg-master-latest-win64-gpl\bin\ffmpeg.exe"
dlls = get_pe_imports(ff)
print("Imported DLLs:", dlls)
for d in dlls:
    try:
        h = ctypes.WinDLL(d)
        print("  OK:", d)
    except Exception as e:
        print("  FAIL:", d, "->", e)

print("\nRelevant env vars:")
for k, v in sorted(os.environ.items()):
    if any(w in k.upper() for w in ["TEMP", "TMP", "SYSTEM", "WIN", "COMSPEC", "USER", "HOME", "APP", "LOCAL", "SHADER", "GPU", "CUDA", "OPENCL", "VULKAN", "AGY"]):
        print(f"  {k}={v}")
