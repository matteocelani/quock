// Subtitle of Settings → On-device models: how many models sit on this phone and what they weigh.

const BYTES_PER_MB = 1024 ** 2;
const BYTES_PER_GB = 1024 ** 3;

// One decimal of GB, as the Settings frame draws "2.6 GB"; the shared formatter keeps two.
function formatWeight(bytes: number): string {
  if (bytes >= BYTES_PER_GB) return `${(bytes / BYTES_PER_GB).toFixed(1)} GB`;
  return `${Math.round(bytes / BYTES_PER_MB)} MB`;
}

export function formatOnDeviceSummary(count: number, totalBytes: number): string {
  if (count <= 0) return "None installed";
  const noun = count === 1 ? "model" : "models";
  return `${count} ${noun} · ${formatWeight(totalBytes)}`;
}
