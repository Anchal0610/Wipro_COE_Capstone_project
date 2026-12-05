export function allowedType(buffer, type) {
  if (type === "image/png")
    return buffer
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/jpeg")
    return (
      buffer.length >= 4 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  if (type === "application/pdf")
    return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
  return false;
}

export function safeFilename(value = "download") {
  return (
    value
      .replace(/[^a-zA-Z0-9_.-]/g, "_")
      .replace(/^\.+/, "")
      .slice(0, 100) || "download"
  );
}
