export interface IHealthStatus {
  uptime: number;
  db: "connected" | "disconnected";
  config: "valid" | "invalid";
  configIssues: string[];
  timestamp: string;
}
