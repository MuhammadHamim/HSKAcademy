export interface IHealthStatus {
  uptime: number;
  db: "connected" | "disconnected";
  timestamp: string;
}
