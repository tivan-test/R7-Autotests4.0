import { walkReportName } from '../runner/report-name';

export type AgentReportNaming = {
  waveId: number; startedAt?: string; agentFinishedAt?: string; agentName?: string; agent?: { sent?: boolean };
};

// Old documents retain their original title; retries reuse the title saved before the create RPC.
export function savedAgentReportName(campaignId: string, wave: AgentReportNaming): string {
  return wave.agentName ?? `Автоматизация · ${campaignId} · волна ${wave.waveId}`;
}

export function prepareAgentReportName(wave: AgentReportNaming, finishedAt: string): void {
  if (wave.agent?.sent || wave.agentName) return;
  if (!wave.startedAt) throw Error('Не сохранено начало обхода. Уточните фактическое время; дату не подставлять задним числом.');
  const name = walkReportName(wave.startedAt, finishedAt);
  wave.agentFinishedAt = finishedAt;
  wave.agentName = name;
}
