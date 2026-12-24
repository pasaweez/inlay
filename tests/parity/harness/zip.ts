// The app stores its ZIP entries without compression, so the central directory is all a test needs.
export function readZipEntries(zip: Buffer) {
  const entries: { name: string; bytes: Buffer }[] = [];
  for (
    let at = zip.indexOf('PK\x01\x02');
    at >= 0;
    at = zip.indexOf('PK\x01\x02', at + 4)
  ) {
    if (zip.readUInt16LE(at + 10) !== 0)
      throw new Error('A ZIP entry is compressed');
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const start =
      local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    entries.push({
      name: zip.toString('utf8', at + 46, at + 46 + nameLength),
      bytes: zip.subarray(start, start + size),
    });
  }
  return entries;
}
