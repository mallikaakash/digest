import styles from "./ingest-badge.module.css";

const LABELS = {
  pending: "Pending",
  processing: "Processing",
  ready: "Ready",
  failed: "Failed",
} as const;

type IngestStatus = keyof typeof LABELS;

export function IngestBadge({ status }: { status: IngestStatus }) {
  return (
    <span className={`${styles.badge} ${styles[status]}`} data-status={status}>
      {LABELS[status]}
    </span>
  );
}