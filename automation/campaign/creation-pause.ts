// Remove this guard when the replacement admission process is accepted.
export function assertCampaignEnabled(): void {
  throw Error('Автоматизация кампании временно приостановлена до приёмки допуска новых автотестов.');
}
