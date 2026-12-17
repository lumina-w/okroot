import { Alert } from "@/shared/ui";

interface ScannerErrorAlertProps {
  message: string;
}

export function ScannerErrorAlert({ message }: ScannerErrorAlertProps) {
  return <Alert variant="destructive">{message}</Alert>;
}
